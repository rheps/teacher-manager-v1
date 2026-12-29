# Teacher Manager

경기도교육청 선생님의 학교 업무를 돕는 Windows 프로그램입니다.

- 만든 사람: **Big-Silver EDU LAB** (부천 중원고등학교 교사 김대은)
- 제품 안내: https://big-silver.xyz/teacher-google-automation
- 문의: https://big-silver.xyz/support/teacher-google-automation

## 하는 일

- **출결관리:** 출결을 기록하고, 출결 신고서를 만들고, 나이스에 출결을 입력합니다.
- **Brity messenger 도우미:** 쪽지를 요약정리하고, 일정과 할 일을 등록합니다.
- **일정 · 할 일:** 오늘 일정과 할 일을 한 창에서 봅니다.
- **수업 시간표 관리:** 수업 시간표, 수업교환, 시험감독을 관리합니다.
- **학부모 알림장:** 학생과 학부모에게 알림장을 보냅니다.

## 설치하기 전에

- **1.01은 공개 현장시험판입니다. 지금은 개발자가 Google에 테스트 사용자로 등록한 계정만 로그인할 수 있습니다.**
- 경기도교육청 학교 계정(`goedu.kr`)으로 로그인합니다.
- PC에 Teacher Manager 5.x가 설치되어 있으면 먼저 제거합니다.
- 64비트 Windows 10 또는 Windows 11에서 씁니다.

## 설치하기

1. [최신 버전 페이지](https://github.com/rheps/teacher-manager-v1/releases/latest)에서 `TeacherManager-Setup-1.01.exe`를 내려받습니다.
2. 내려받은 파일을 두 번 누릅니다.
3. 「Windows의 PC 보호」 창이 나오면 **추가 정보 → 실행**을 누릅니다.
4. **다음**을 누르고, 설치가 끝나면 **마침**을 누릅니다.
5. 처음 설정의 순서대로 Google 계정으로 로그인합니다.

처음 설정의 순서입니다.

1. 시작 전 준비
2. Google 계정 로그인
3. 내 정보
4. 하루 일과
5. 시간표
6. 담임학급 학생·학부모 명단 (담임만)
7. 휴일·학사일정
8. AI 연결
9. 메신저 내 단축키 입력 후 생성
10. Google Calendar
11. 동작 · 단축키 설정

설치 파일에 코드 서명 인증서가 없어서 게시자를 알 수 없다는 Windows 경고가 나올 수 있습니다.

## 업데이트

새 버전이 나오면 프로그램의 홈에 알림이 나옵니다. 「버전 및 제작 정보」에서 직접 확인할 수도 있습니다. 업데이트해도 설정은 그대로 남습니다.

## 오류 자동 보고

프로그램이 작업을 끝내지 못하면 어느 작업에서 무엇이 잘못됐는지를 개발자에게 자동으로 보냅니다. 보내는 내용은 학교 Google 계정 주소, 내 정보의 이름·학교·학년·반, 프로그램 버전, Windows 버전, 실패한 작업 이름, 오류 종류와 원인, 발생 시각, 오류 식별번호입니다. 학생 이름, 쪽지와 첨부파일의 내용, 로그인 토큰, 컴퓨터 폴더 경로는 보내지 않습니다. 설정의 「오류 자동 보고」에서 끌 수 있습니다.

## 이 저장소의 파일

`skills/teacher-task-manager` 폴더에 프로그램 화면과 기능의 코드가 있습니다. 서버의 코드는 없습니다.

## 문의와 문제 제보

- 지원 페이지: https://big-silver.xyz/support/teacher-google-automation
- 개인정보처리방침: https://big-silver.xyz/privacy/teacher-google-automation
- GitHub Issues: https://github.com/rheps/teacher-manager-v1/issues
