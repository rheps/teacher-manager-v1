"""프로그램 이름표 — Teacher Manager 6이 Windows에서 쓰는 이름을 한곳에 둔다.

RENAME-V1-02 (owner 2026-12-28): the internal name is "TeacherManager" (it was "TeacherManager6"). The install
folder, the executables and the registry key are now those of Teacher Manager 5.x too, so the two are no longer
installed side by side: Setup stops while 5.x is installed, and it moves an install and the settings folders made
under the old name (installer/rename_from_v6.iss). The settings folder, helper window class, AppId and local ports
stay different from 5.x. Nothing here reads, writes or moves a 5.x settings folder (LEGACY_* below).

두 실행 파일(TeacherManager.exe, TeacherManagerHelper.exe)이 같은 AppUserModelID를 붙이고,
시작 메뉴 바로가기에도 같은 값을 달아야 한다. 하나라도 다르면 윈도우가 짝을 못 찾아
오른쪽 아래 알림에 기본 아이콘을 쓴다. 그 짝짓기 결과는 캐시에 남는데 새로 설치하거나
탐색기가 다시 시작될 때 지워져서, 됐다 안 됐다 하는 것처럼 보였다(2026-07-29).
"""
from __future__ import annotations

import sys

# 화면에 보이는 이름: 홈 창 제목, 바로가기 이름, 제거 목록 이름.
# RENAME-V1-01 (owner 2026-12-23): shown as "Teacher Manager" (it was "Teacher Manager 6"). 5.x shows the same
# title, so every window search below and in the installer also checks the owning process (own_process).
APP_NAME = "Teacher Manager"
# 폴더·레지스트리·임시 폴더에 쓰는 이름.
APP_SLUG = "TeacherManager"
VENDOR_DIR = "BigSilverEduLab"

APP_USER_MODEL_ID = "BigSilverEduLab.TeacherManager"

DASHBOARD_EXE = "TeacherManager.exe"
HELPER_EXE = "TeacherManagerHelper.exe"
TOOLS_EXE = "TeacherManagerTools.exe"

# installer.iss: AppId, SetupMutex(= component_lock.LIFECYCLE_MUTEX_NAME), InstallDir 레지스트리.
INSTALLER_APP_ID = "B9851532-CF47-42A5-A5DD-24B8973BBCE0"
LIFECYCLE_MUTEX_NAME = f"TeacherManagerLifecycle-{INSTALLER_APP_ID}"
INSTALL_REGISTRY_KEY = r"Software\BigSilverEduLab\TeacherManager"
AUTOSTART_VALUE_NAME = "TeacherManagerHelper"
HWP_MODULE_NAME = "TeacherManager"

DASHBOARD_MUTEX_NAME = "Local\\BigSilverEduLab.TeacherManager.Dashboard"
HELPER_MUTEX_NAME = "Local\\TeacherManagerHelper"
HELPER_WINDOW_CLASS = "TeacherManagerTrayWindow"

# 설정 루트: 사용자 홈 아래 TeacherManager. 5.x의 TeacherTaskManager는 읽지도 쓰지도 옮기지도 않는다.
CONFIG_DIR_NAME = "TeacherManager"

# 127.0.0.1 포트. 5.x는 첨부 49271, 화면 파일 42001(pywebview 기본값)을 쓴다.
ATTACHMENT_PORT = 49371
PAGE_PORTS = (42061, 42062, 42063, 42064, 42065)

TEMP_DIR_NAME = "TeacherManager"
UPDATE_TEMP_DIR_NAME = "TeacherManager-Update"
HTTP_AGENT = "TeacherManager"

# 5.x가 쓰는 이름. 이 프로그램이 건드리면 안 되는 대상을 가려내는 데만 쓴다.
LEGACY_CONFIG_DIR_NAMES = ("TeacherTaskManager", "TeacherTaskManager-backup", "TeacherTaskManager-recovery")
LEGACY_SERVER_HOST_MARKS = ("bigsilver-teacher-assistant",)


def _shell32_setter():
    """윈도우 API에서 실제 이름표 함수를 찾아온다.

    이 조회(속성 찾기) 자체가 AttributeError를 던질 수 있는 환경도 있어서
    apply_app_identity의 try 블록 안에서만 불러야 한다 — 밖에서 부르면 그
    실패가 run_tray()·dashboard.main() 맨 앞에서 그대로 튀어 프로그램이
    시작하다가 죽는다.
    """
    import ctypes

    return ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID


def apply_app_identity(setter=None) -> bool:
    """이 프로세스에 이름표를 붙인다. 못 붙여도 실행은 계속한다."""
    try:
        if setter is None:
            if sys.platform != "win32":
                return False
            setter = _shell32_setter()
        setter(APP_USER_MODEL_ID)
    except Exception:  # noqa: BLE001 - 이름표를 못 붙여도 프로그램은 돌아야 한다
        return False
    return True
