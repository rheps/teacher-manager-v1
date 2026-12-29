"""TM6-ISOLATE-01: find only this program's own windows.

Teacher Manager 5.x may be installed and running on the same PC. A window class or a title alone does not say whose
window it is, so every place that focuses, messages or closes "our" helper or Home window asks here. A window counts
as ours only when its process is one of this program's executables:

- installed app: the process image is TeacherManager.exe, TeacherManagerHelper.exe or TeacherManagerTools.exe
  in the same folder as the running executable;
- source run: the process image is a Python interpreter (the window class and title are already TM6's own).

A process whose image cannot be read is not ours.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

from . import app_identity

_OWN_EXE_NAMES = frozenset(
    name.casefold() for name in (app_identity.DASHBOARD_EXE, app_identity.HELPER_EXE, app_identity.TOOLS_EXE)
)
_SEARCH_LIMIT = 64


def process_image_path(pid: int) -> str:
    """Full path of a process's executable, or '' when it cannot be read."""
    if sys.platform != "win32" or not pid:
        return ""
    import ctypes
    from ctypes import wintypes

    kernel32 = ctypes.windll.kernel32
    kernel32.OpenProcess.restype = wintypes.HANDLE
    kernel32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    kernel32.QueryFullProcessImageNameW.argtypes = [
        wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR, ctypes.POINTER(wintypes.DWORD),
    ]
    kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
    process = kernel32.OpenProcess(0x1000, False, int(pid))  # PROCESS_QUERY_LIMITED_INFORMATION
    if not process:
        return ""
    try:
        size = wintypes.DWORD(32768)
        buffer = ctypes.create_unicode_buffer(size.value)
        if not kernel32.QueryFullProcessImageNameW(process, 0, buffer, ctypes.byref(size)):
            return ""
        return buffer.value
    finally:
        kernel32.CloseHandle(process)


def is_own_image(image_path: str, *, executable: str | None = None, frozen: bool | None = None) -> bool:
    """Whether a process image belongs to this program (see the module text)."""
    if not image_path:
        return False
    own = Path(executable or sys.executable)
    if frozen is None:
        frozen = bool(getattr(sys, "frozen", False))
    image = Path(image_path)
    name = image.name.casefold()
    if frozen:
        if name not in _OWN_EXE_NAMES:
            return False
        return os.path.normcase(os.path.abspath(str(image.parent))) == os.path.normcase(
            os.path.abspath(str(own.parent))
        )
    return name.startswith("python") and own.name.casefold().startswith("python")


def window_process_id(handle) -> int:
    import ctypes
    from ctypes import wintypes

    user32 = ctypes.windll.user32
    user32.GetWindowThreadProcessId.restype = wintypes.DWORD
    user32.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
    pid = wintypes.DWORD(0)
    user32.GetWindowThreadProcessId(handle, ctypes.byref(pid))
    return int(pid.value)


def is_own_window(handle, *, exclude_self: bool = False, image_of=None, pid_of=None) -> bool:
    """Whether a top-level window belongs to one of this program's processes."""
    try:
        pid = (pid_of or window_process_id)(handle)
    except Exception:  # noqa: BLE001 - a window we cannot identify is not ours
        return False
    if not pid:
        return False
    if pid == os.getpid():
        return not exclude_self
    try:
        return is_own_image((image_of or process_image_path)(pid))
    except Exception:  # noqa: BLE001
        return False


def own_windows(class_name: str | None = None, title: str | None = None, *, exclude_self: bool = False,
                find_window_ex=None, owned=None) -> list:
    """Top-level windows with this class and/or title that belong to this program."""
    if class_name is None and title is None:
        return []
    if find_window_ex is None:
        if sys.platform != "win32":
            return []
        import ctypes
        from ctypes import wintypes

        user32 = ctypes.windll.user32
        user32.FindWindowExW.restype = wintypes.HWND
        user32.FindWindowExW.argtypes = [wintypes.HWND, wintypes.HWND, wintypes.LPCWSTR, wintypes.LPCWSTR]
        find_window_ex = user32.FindWindowExW
    owned = owned or (lambda handle: is_own_window(handle, exclude_self=exclude_self))
    found = []
    handle = None
    for _ in range(_SEARCH_LIMIT):  # 같은 이름 창이 비정상적으로 많아도 무한히 돌지 않게
        handle = find_window_ex(None, handle, class_name, title)
        if not handle:
            break
        if owned(handle):
            found.append(handle)
    return found


def find_own_window(class_name: str | None = None, title: str | None = None, *, exclude_self: bool = False):
    """The first such window, or None."""
    windows = own_windows(class_name, title, exclude_self=exclude_self)
    return windows[0] if windows else None


def helper_window():
    """This program's helper (tray) window, or None. Never a Teacher Manager 5.x helper."""
    return find_own_window(app_identity.HELPER_WINDOW_CLASS, None)
