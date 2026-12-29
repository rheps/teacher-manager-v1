from __future__ import annotations

from pathlib import Path

from . import app_identity, bundle_paths


LEGACY_CONFIG_DIR_MESSAGE = (
    "이 폴더는 예전 Teacher Manager 5의 설정 폴더라서 쓸 수 없어요."
)


def default_config_dir() -> Path:
    return Path.home() / app_identity.CONFIG_DIR_NAME


def is_legacy_config_dir(config_dir, home: Path | None = None) -> bool:
    """TM6-ISOLATE-01: whether a folder is a Teacher Manager 5.x settings folder under the user home, or inside one.

    Teacher Manager 6 never reads, writes or moves those folders. An address that cannot be resolved counts as one.
    """
    try:
        target = Path(config_dir).expanduser().resolve()
        base = (home or Path.home()).resolve()
    except (OSError, RuntimeError, ValueError):
        return True
    for name in app_identity.LEGACY_CONFIG_DIR_NAMES:
        legacy = base / name
        if target == legacy or legacy in target.parents:
            return True
    return False


def backup_root(config_dir: Path) -> Path:
    """개발 초기화가 옛 설정을 옮겨 두는 형제 폴더 (TeacherManager-backup)."""
    return Path(config_dir).parent / f"{app_identity.CONFIG_DIR_NAME}-backup"


def recovery_root(config_dir: Path) -> Path:
    """복구 때 겹치는 현재 자료를 보관하는 형제 폴더 (TeacherManager-recovery)."""
    return Path(config_dir).parent / f"{app_identity.CONFIG_DIR_NAME}-recovery"


def bridge_state_dir(config_dir: Path) -> Path:
    return Path(config_dir) / "brity-bridge"


def settings_path(config_dir: Path) -> Path:
    return bridge_state_dir(config_dir) / "settings.json"


def history_path(config_dir: Path) -> Path:
    return bridge_state_dir(config_dir) / "history.json"


def logs_dir(config_dir: Path) -> Path:
    return bridge_state_dir(config_dir) / "logs"


def last_status_path(config_dir: Path) -> Path:
    return bridge_state_dir(config_dir) / "last-status.json"


def profile_path(config_dir: Path) -> Path:
    return Path(config_dir) / "profile.generated.json"


def update_state_path(config_dir: Path) -> Path:
    return Path(config_dir) / "update-state.json"


def attendance_install_record_path(config_dir: Path) -> Path:
    return Path(config_dir) / "attendance-install.generated.json"


def attendance_install_backup_path(config_dir: Path) -> Path:
    return (
        Path(config_dir)
        / "attendance-install.before-copy-switch.generated.json"
    )


def attendance_connect_backup_path(config_dir: Path) -> Path:
    return (
        Path(config_dir)
        / "attendance-install.before-connect.generated.json"
    )


def attendance_setup_status_path(config_dir: Path) -> Path:
    return Path(config_dir) / "attendance-setup-status.generated.json"


def fresh_start_flag_path(config_dir: Path) -> Path:
    return Path(config_dir) / "dev-fresh-start.flag"


def last_run_version_path(config_dir: Path) -> Path:
    return Path(config_dir) / "last-run-version.txt"


def skill_root() -> Path:
    return bundle_paths.bundle_root()
