/* 수업 시간표 관리 (TT-REBUILD-01): every word the rebuilt screens show.
   Design: docs/design/class-timetable/05-ui-rebuild-design.en.md. One place, so that a wording change is one edit. */
(function () {
  'use strict';
  const TT = window.TMTT = window.TMTT || {};
  const n = (count, unit) => count + unit;
  TT.Text = Object.freeze({
    title: '수업 시간표 관리',
    menuLabel: '수업 시간표 관리 화면',
    menuOpen: '메뉴 펼치기', menuClose: '메뉴 접기',
    reload: '다시 읽기',
    readAt: time => time + '에 읽음',
    // The groups and rows of the left menu are 컴시간's (planning-34, picture confirmed by the owner 2026-12-25).
    group: { mine: '내 수업', basic: '기초자료', special: '특별작업', assign: '시간표 배정', daily: '일과진행', exam: '시험감독', data: '학교 자료' },
    menu: {
      mine: '내 시간표', class: '학급 시간표', req: '교환·보강', notice: '알림', room: '교실 예약',
      // 보기와 출력 (step 3, part 5).
      daytable: '전체 시간표', freetime: '공강 시간 확인', changes: '결보강 내역', neislist: '나이스용 수업교환 목록',
      load: '교사별시수표 불러오기', basics: '기본사항 등록', dayhours: '요일별 시수', register: '시수표 등록부', bells: '일과시간 등록',
      // 특별작업 (step 2, part 3): 컴시간's rows after 이동/배정금지 and 일괄 배정하기.
      consec: '연속수업 배정', sync: '동시수업 배정', sroom: '특별실 배정', multi: '복수교사 열람', tools: '특별작업 도구',
      // 손으로 짜기 (step 2, part 2): 컴시간's names. `base` is the page that places lessons by hand.
      forbid: '이동/배정금지', batch: '일괄 배정하기',
      // 자동배정 (step 2, part 4): 컴시간's first row of 시간표 배정.
      search: '배정검색(자동배정)',
      base: '수동으로 수정하기', worklog: '작업기록 열람', dates: '날짜등록', apply: '기초시간표 반영하기',
      week: '주간 시간표', desk: '수업교환 요청대장', hours: '수업시수 열람', log: '작업기록 열람',
      // 하루와 한 주 바꾸기 (step 3, part 4): 컴시간's names.
      dayset: '일일 일과시간 · 요일별시수', dayswap: '교시간 · 요일간 수업교환',
      // 결강과 보강 (step 3, part 3): 컴시간's names.
      dbatch: '일괄 배정하기', sbatch: '특별보강 일괄배정', free: '수업없는 교사열람', covers: '특별보강 교사목록',
      neis: '나이스에서 가져오기', course: '고교학점제',
      exams: '고사 시간표', seats: '감독 배정'
    },
    role: { admin: '학교 관리자', manager: '수업계(일과계)', teacher: '일반 교사',
      job: { plan: '시간표 편성', publish: '시간표 공개', cover: '보강 조정', approve: '수업 교환 승인', exam: '시험감독 배정' } },
    count: {
      req: (answer, claim) => [answer ? '답할 요청 ' + n(answer, '건') : '', claim ? '맡을 수 있는 보강 ' + n(claim, '건') : ''].filter(Boolean).join(' · '),
      notice: unread => unread ? '안 읽은 알림 ' + n(unread, '건') : '',
      desk: count => '처리할 요청 ' + n(count, '건')
    },

    /* the whole window */
    loading: '시간표를 읽는 중…',
    vacant: '아직 공개된 시간표가 없어요.',
    confirmSchool: '이 학교에서 근무하시나요?',
    confirmYes: '맞아요',
    noTerm: '아직 학기가 없어요. 수업계(일과계) 선생님이 학기를 만들면 여기에 나와요.',
    noTermAdmin: '수업계(일과계)를 정하는 곳: 기본 설정 → 우리 학교 관리자',
    openSettings: '기본 설정 열기',
    home: '홈',
    termFirst: '먼저 「기본사항 등록」에서 학년도를 만들어 주세요.',
    notPublished: '아직 공개된 시간표가 없어요.',
    notBuilt: '이 화면은 아직 만드는 중이에요.',
    band: {
      read: '시간표를 읽지 못했어요.',
      lost: '보냈는데 답을 받지 못했어요.',
      empty: '아직 서버에 기록이 없어요. 잠시 뒤 다시 확인해 주세요.',
      check: '결과 확인', again: '다시 읽기', drop: '그만두고 다시 읽기'
    },
    save: { failed: '파일을 저장하지 못했어요.', big: '내용이 너무 커서 저장하지 못했어요.' },
    error: {
      stale: '그 사이에 시간표가 바뀌었어요. 다시 읽었어요.',
      conflict: '다른 수업이나 예약과 겹쳐요.',
      partial: '함께 바뀌어야 하는 수업이 범위 밖에 있어요.',
      independent: '본인 수업이 들어 있어 다른 담당 선생님이 해야 해요.',
      expired: '시간이 지났어요.',
      capacity: '교실 정원이나 저장 한도를 넘어요.',
      denied: '이 일을 할 권한이 없어요.',
      period: '요일별 시수를 넘는 교시예요.',
      invalid: '보낸 내용을 서버가 받지 않았어요.',
      weekdays: '월요일부터 금요일까지만 넣을 수 있어요.',
      failed: '하지 못했어요. 원인은 확인하지 못했어요.',
      lost: '결과를 확인하지 못했어요.',
      busy: '앞의 일이 끝나면 다시 눌러 주세요.'
    },
    done: {
      result: '보낸 일이 처리된 것을 확인했어요.',
      roleNew: '맡은 일이 생겼어요. 왼쪽 메뉴를 확인해 주세요.',
      roleGone: '맡은 일이 바뀌어 화면을 닫았어요.'
    },

    /* shared parts */
    week: { prev: '이전 주', now: '이번 주', next: '다음 주', none: '그 주에는 시간표가 없어요.' },
    period: p => p + '교시',
    classOf: (grade, group) => grade + '학년 ' + group + '반',
    classShort: (grade, group) => grade + '-' + group,
    ba: { what: '', now: '지금', next: '바꾼 뒤', before: '바꾸기 전', after: '바꾼 뒤', gone: '없어짐', added: '새로 생김' },
    tag: { changed: '바뀜', cover: '보강', exam: '시험', wait: '동의 기다림', approve: '처리 기다림', approved: '업로드 전', recruit: '보강 모집 중', asked: '보강 요청함', taken: '보강 처리 기다림',
      swapAsked: '수업계에 보냄', held: '요청 있음', noMove: '이동금지', noAssign: '배정금지', swapTicked: '교환 고름' },
    estimated: '시각은 어림값',
    none: '없음',
    cancel: '그만두기',
    close: '닫기',
    more: '더보기',
    reasonOptional: '사유 (선택)',
    reasonRequired: '사유',
    pageNext: '다음', pagePrev: '이전',

    /* 내 시간표 */
    mine: {
      next: '다음 수업',
      nextNone: '남은 수업이 없어요.',
      posts: '맡은 업무', postBy: name => '담당 ' + name, postsBad: '맡은 업무를 읽지 못했어요.',
      tomorrow: '내일',
      toAnswer: (answer, claim) => [answer ? '답할 요청 ' + answer : '', claim ? '맡을 수 있는 보강 ' + claim : ''].filter(Boolean).join(' · '),
      openReq: '교환·보강 열기',
      picked: '고른 수업',
      pickHint: '표에서 수업을 누르면 여기에 그 수업이 나와요.',
      when: '때', room: '교실', with: '함께', request: '요청', kind: '자리', klass: '반', subject: '과목', teacher: '선생님',
      noLessons: '공개된 시간표에 내 수업이 없어요.',
      swap: '수업교환 신청', coveredFor: '결강 교사',
      duty: '감독', dutyMain: '정', dutySub: '부',
      dutyOf: index => (index ? '부감독' : '정감독'),
      dutyCard: '시험감독', dutyRest: '남은 감독', dutyNone: '남은 감독이 없어요.', dutyBad: '감독 날짜를 읽지 못했어요.',
      why: {
        past: '이미 지난 수업이에요.',
        locked: '이동금지 수업이라 바꿀 수 없어요.',
        block: '연속 수업이라 하나만 바꿀 수 없어요.',
        request: '이 수업에 열린 요청이 있어요.'
      },
      swapPick: '옮길 교시 고르기',
      swapTitle: '수업교환 신청',
      swapSend: '신청 보내기',
      // The exchanges ticked for several of my lessons, sent with one press (exchange-14).
      swapChosen: '고른 교환', swapDrop: '빼기', swapOther: '다른 수업 고르기',
      swapSent: count => count > 1 ? '수업교환 신청 ' + n(count, '건') + '을 보냈어요.' : '수업교환 신청을 보냈어요.',
      cell: { mine: '내 수업', chosen: '바꿀 내 수업' }
    },

    /* 수업교환 (step 3 part 2): the possible exchanges of a lesson, the request, [처리], [바로 교환], the cancel */
    swap: {
      // Why a cell or a lesson cannot be used: the server's code, and for 'taken' what is taken and on whose side.
      cell: {
        request: '요청 있음', locked: '이동금지', cover: '결·보강 있음', double: '연속 수업', multi: '복수교사', merged: '합반', room: '특별실',
        name: '미가입 교사', forbid: '배정금지', mark: '배정금지', holiday: '휴업일', exam: '시험', week: '다른 주', groups: '반 구성이 다름',
        mine: '내 수업과 겹침', theirs: '상대 수업과 겹침', klass: '반 수업과 겹침', place: '교실 겹침', unknown: '더 찾기'
      },
      why: {
        request: '이 수업에 열린 요청이 있어요.',
        locked: '이번 주에 이동금지인 수업이에요.',
        cover: '결·보강이 걸린 수업이에요.',
        double: '연속 수업이에요.',
        multi: '여러 선생님이 함께 가르치는 수업이에요.',
        merged: '여러 반이 함께 듣는 수업이에요.',
        room: '교과교실 · 특별실을 쓰는 수업이에요.',
        name: '아직 가입하지 않은 선생님의 수업이에요.',
        forbid: '그 시간은 배정금지예요.',
        mark: '그 시간은 이번 주에 배정금지예요.',
        holiday: '휴업일이에요.',
        exam: '그 시간에 반의 시험이 있어요.',
        week: '다른 주의 수업이에요.',
        groups: '두 수업의 반 구성이 달라요.',
        taken: '그 시간에 다른 수업이나 예약이 있어요.',
        changed: '신청한 뒤에 수업이 바뀌었어요.',
        teacher: '이 교환의 선생님이 이제 학교에 없어요.'
      },
      deeper: '눌러서 이 교시로 옮기는 방법을 더 찾아요',
      ways: count => n(count, '가지'),
      finding: '가능한 교환을 찾는 중…',
      failed: '가능한 교환을 읽지 못했어요.',
      none: '이번 주에 가능한 교환이 없어요.',
      noneWish: '이 교시로 옮기는 교환을 찾지 못했어요.',
      wish: slot => slot + '(으)로 옮기는 교환',
      all: '전체 보기',
      more: '더 찾기',
      toDesk: '수업계에 보내기',
      sentDesk: count => count > 1 ? '수업 ' + n(count, '개') + '를 수업계에 보냈어요.' : '수업을 수업계에 보냈어요.',
      points: total => total + '점',
      people: count => '동의 ' + n(count, '명'),
      days: count => count ? count + '일 차이' : '같은 날',
      streak: (count, name) => count > 2 ? (name ? name + ' ' : '') + count + '교시 연속' : '연속 수업 없음',
      weekly: count => '이번 주 교환 ' + n(count, '회'),
      moves: count => '수업 ' + n(count, '개') + ' 이동',
      balance: count => count > 0 ? '하루 수업 +' + count : '부담 고름',
      pick: '이 교환 고르기',
      tag: { trip: '출장', training: '연수', sick: '병가', event: '학교 행사', other: '기타' },
      tagLabel: '사유',
      memo: '메모 (선택)',
      consent: '동의', refuse: '거절', back: '동의 철회',
      consented: '동의', refused: '거절', waiting: '답 기다림',
      sent: { yes: '동의했어요.', no: '거절했어요.', back: '동의를 철회했어요.' },
      state: {
        myConsent: '내 동의 기다림', otherConsent: '상대 동의 기다림', agreed: '처리 기다림', asked: '수업계가 찾는 중', offered: '고를 차례',
        offeredDesk: '선생님이 고르는 중', done: '처리됨', approved: '처리됨 · 업로드 전', unable: '처리불가', refused: '거절됨', withdrawn: '취소함',
        cancelled: '교환 취소됨', corrected: '정정됨'
      },
      unable: '시간표가 바뀌어 이 교환을 처리할 수 없어요. 다시 신청해 주세요.',
      unmatched: '상대 없음',
      offers: '수업계가 찾은 교환',
      useOffer: '이 교환으로 신청',
      several: count => '수업 ' + n(count, '개') + ' 교환',
      refusedTitle: '신청하지 못했어요',
      direct: '바로 교환',
      /* the one who handles the timetable */
      process: '처리', processed: '처리했어요.',
      toProcess: '처리할 차례', toFind: '상대 찾을 차례',
      find: '가능한 교환 찾기',
      tell: '선생님에게 알리기', told: '가능한 교환을 선생님에게 알렸어요.',
      tellPick: '알릴 교환을 하나에서 다섯 개까지 골라 주세요.',
      nowPick: '교환을 하나 골라 주세요.',
      nowDone: '교환했어요.',
      warnTitle: '교환하기 전에 확인해 주세요',
      warnSave: '저장하기 전에 확인해 주세요',
      force: '그대로 교환', forceSave: '그대로 저장',
      cancelDone: '완료한 교환 취소', cancelDo: '교환 취소', cancelled: '교환을 취소했어요.',
      later: '후속 변경이 있어 취소할 수 없어요',
      markOn: '이동금지', markOff: '이동금지 풀기', assignOn: '배정금지', assignOff: '배정금지 풀기',
      marked: '저장했어요.',
      waitConsent: '선생님들의 동의를 기다리고 있어요.'
    },

    /* 학급 시간표 */
    cls: {
      pick: '학급 시간표',
      home: '담임학급',
      none: '가르치는 반의 공개된 수업이 없어요.'
    },

    /* 보기와 출력 (step 3 part 5): tt-view.js */
    view: {
      look: '볼 시간표', mine: '내 시간표', teacher: '교사', klass: '학급', room: '강의실', titleOf: name => name + ' 시간표',
      period: '교시', day: '날짜', date: '날짜', kind: '구분', was: '원래', next: '바뀐 뒤', note: '비고', nextSubject: '바뀐 과목', nextTeacher: '바뀐 교사',
      print: '인쇄', excel: '엑셀', printedAt: '인쇄한 때', nothing: '인쇄하거나 저장할 내용이 없어요.', fileFailed: '파일을 만들지 못했어요.',
      hidden: '아직 표시되지 않음', hiddenDay: '이날의 시간표는 아직 표시되지 않아요.',
      names: '교사 이름 표시', dayTitle: grade => '전체 시간표 ' + grade, allGradesPrint: '모든 학년 인쇄',
      freeTitle: '공강 시간 확인', hasLesson: '수업 있음', allFree: '고른 선생님이 모두 비어 있어요.',
      sortBy: '보기', byTeacher: '교사별', byClass: '학급별', useless: '불필요 변경시간 제거하기',
      hiddenRows: count => '감춘 줄 ' + n(count, '개'), otherGrades: count => '다른 학년 변경 ' + n(count, '건'),
      noneDay: '이날에는 바뀐 수업이 없어요.', noneWeek: '이번 주에는 바뀐 수업이 없어요.',
      once: '중복제거', coverOnly: '특별보강만 보기',
      kinds: { exchange: '수업교환', cover: '보강', gone: '없어짐', other: '직접 변경' },
      why: { holiday: '휴업일', hours: '요일별시수', exam: '시험', none: '보강교사 없음' },
      swapped: slot => slot + '와 교환', before: text => '원래 ' + text,
      bulk: { teachers: '모든 교사 인쇄', classes: '모든 학급 인쇄', changedTeachers: '변경있는 교사만 인쇄', changedClasses: '변경있는 학급만 인쇄' }
    },

    /* 교환·보강 */
    req: {
      answer: '답할 것', recruiting: '모집 중인 보강', going: '진행 중인 요청', ended: '끝난 요청',
      emptyAll: '아직 요청이나 모집이 없어요.',
      emptyAnswer: '답할 요청이 없어요.',
      emptyRecruit: '모집 중인 보강이 없어요.',
      emptyGoing: '진행 중인 요청이 없어요.',
      swap: '교환', cover: '보강',
      teacherOf: name => name + ' 선생님',
      mineWord: '내',
      state: {
        myAnswer: '내 답 기다림', otherAnswer: '상대 답 기다림', review: '담당 선생님이 확인하는 중', agreed: '처리 기다림',
        recruiting: '모집 중', asked: '부탁받음', applied: '지원함', reserved: '맡기로 함 · 처리 기다림', reservedMine: '내가 맡기로 함 · 처리 기다림',
        taken: '맡기로 함 · 처리 기다림', takenMine: '내가 맡기로 함 · 처리 기다림', closed: '모집 종료',
        approved: '정해짐 · 업로드 전', published: '보강 배정됨', rejected: '거절됨', withdrawn: '취소함', expired: '모집 전', cancelled: '보강 취소됨',
        stale: '처리불가', corrected: '정정됨'
      },
      // Why a 모집 cannot be carried out any more (cover-12).
      staleWhy: { changed: '수업이 바뀌었어요.', taken: '맡기로 한 선생님에게 그 시간에 다른 수업이 생겼어요.', teacher: '맡기로 한 선생님이 이제 이 학교에 없어요.', exam: '그 시간에 반의 시험이 있어요.' },
      answers: '답',
      accepted: '수락', waiting: '답 기다림', refused: '거절',
      reason: '사유',
      substitute: '맡는 선생님',
      overlapDuty: when => when + '에는 내 시험감독이 있어요.',
      refuse: '거절', accept: '수락',
      cannot: '못 해요', willDo: '맡을게요',
      withdrawRequest: '요청 취소', withdrawTake: '맡기 취소',
      filled: '다른 선생님이 이미 맡았어요.',
      sent: { reply: '답을 보냈어요.', take: '이 보강을 맡기로 했어요. 수업계가 처리해요.', withdraw: '취소했어요.' },
      endedMore: count => '끝난 요청 ' + n(count, '건') + ' 보기',
      endedLess: '끝난 요청 접기'
    },

    /* 알림 */
    notice: {
      empty: '아직 알림이 없어요.', workBad: '학교 업무 알림을 읽지 못했어요.',
      kind: {
        publish: '수업 변경', homeroom: '담임학급 수업 변경', swap: '수업교환 요청', cover: '보강 요청', recruit: '보강 모집', claim: '보강 지원', reply: '답',
        withdraw: '취소', decide: '결정', restore: '정정', stale: '처리불가', exam: '시험감독', grant: '맡은 일', revoke: '맡은 일',
        agreed: '수업교환', swapOpen: '수업교환', offer: '수업교환', process: '수업교환 처리', swapCancel: '수업교환 취소',
        coverSet: '보강', coverCancel: '보강 취소', recruitEnd: '보강 모집', times: '일과시간 변경', booking: '교실 예약'
      },
      line: {
        publish: count => '내 수업 ' + n(count, '개') + '가 바뀌었어요',
        publishNew: count => '내 수업 ' + n(count, '개') + '가 업로드됐어요',
        homeroom: count => '담임학급 수업 ' + n(count, '개') + '가 바뀌었어요',
        swap: '수업교환 요청이 왔어요', cover: '보강 요청이 들어왔어요', recruit: '보강 선생님을 모집해요', claim: '보강을 맡겠다는 선생님이 있어요',
        coverSet: '보강이 배정됐어요', coverMine: '내 수업의 보강이 배정됐어요', coverCancel: '보강이 취소됐어요', recruitEnd: '보강 모집이 끝났어요',
        reply: '요청에 답이 왔어요', withdraw: '요청이나 지원이 취소됐어요', decide: '요청이 결정됐어요', restore: '업로드한 변경이 정정됐어요',
        replyYes: '상대 선생님이 동의했어요', replyNo: '상대 선생님이 거절했어요', replyBack: '상대 선생님이 동의를 철회했어요',
        agreed: '모두 동의한 수업교환이 처리를 기다려요', swapOpen: '상대 없는 수업교환 요청이 왔어요', offer: '수업계가 가능한 교환을 찾았어요',
        process: '수업교환이 처리됐어요', swapCancel: '완료한 수업교환이 취소됐어요',
        stale: '시간표가 바뀌어 요청을 처리할 수 없게 됐어요',
        times: '일과시간이 바뀌었어요', booking: '예약한 교실의 교시가 바뀌었어요. 예약은 그대로예요',
        exam: '시험감독표가 업로드됐어요', grant: '맡은 일이 생겼어요', revoke: '맡은 일이 끝났어요'
      },
      more: { grant: '왼쪽 메뉴에 맡은 일의 화면이 생겼어요.', revoke: '맡았던 일의 화면이 왼쪽 메뉴에서 빠졌어요.', exam: '감독 시간은 「내 시간표」에 나와요.' },
      toRequest: '교환·보강에서 보기', toAnswer: '답하기', toClub: '동아리에서 보기',
      requestGone: '이 알림의 요청은 이제 목록에 없어요.'
    },

    /* 하루와 한 주 바꾸기 (step 3, part 4) */
    day: {
      hours: '요일별시수', times: '일일 일과시간', date: '날짜', base: '기본', none: '수업 없음', off: '휴업일', own: '이 날짜만', usesBase: '이 날짜는 기본 일과시간을 써요.',
      save: '저장', preview: '미리 보기', run: '실행', reset: '기본 일과시간으로 복원', resetOff: '이 날짜는 기본 일과시간을 써요.',
      first: '1교시 시작', lesson: '수업', rest: '휴식', lunch: '점심', lunchAfter: '점심 앞 교시', count: '교시 수', minutes: '분', allGrades: '전 학년', grade: '적용 학년',
      tool: '도구', tools: { period: '교시간 수업교환', date: '요일간 수업교환', order: '전학년 수업교시 변경하기', klass: '동일교시 학급교환' },
      mode: '방법', modes: { copy: '복사하기', move: '이동하기', swap: '맞교환하기' },
      source: '원본', target: '대상', period: '교시', order: '교시 순서', orderOf: i => i + '교시 자리', klassA: '학급', klassB: '바꿀 학급',
      orderBad: '교시 순서에 같은 교시가 두 번 있어요.', needDay: '날짜를 골라 주세요.', sameCell: '원본과 대상이 같아요.',
      lessons: count => '바뀌는 수업 ' + n(count, '개'), cut: count => '그날 교시 수가 적어 빠지는 수업 ' + n(count, '개'),
      concerned: '관련 항목', overlaps: '겹치는 수업', noneConcerned: '관련 항목이 없어요.',
      kind: { exchange: '수업교환', cover: '보강', request: '요청', exam: '시험', booking: '교실 예약', overlap: '겹침' },
      gone: '빠짐', head: { kind: '구분', day: '날짜', period: '교시', klass: '학급', what: '내용' },
      done: { dayHoursSet: '교시 수를 바꿨어요.', dayTimesSet: '일과시간을 바꿨어요.', lessons: '수업을 바꿨어요.', holiday: '휴업일을 넣었어요.', bellTable: '일과시간을 저장했어요.' },
      why: { overlap: '이 수업들이 같은 시간에 겹쳐요. 먼저 고쳐 주세요.', holiday: '옮길 날짜가 휴업일이에요.', leftover: '업로드를 기다리는 수업이 있어요. 먼저 업로드해 주세요.',
        same: '바뀌는 것이 없어요.', hours: '그날 교시 수보다 많은 교시예요.' },
      memo: '메모지', memoSave: '저장', memoSaved: '메모지를 저장했어요.', memoBy: (name, at) => [name, at].filter(Boolean).join(' · '),
      memoClash: '다른 사람이 먼저 메모지를 저장했어요. 내 글은 저장되지 않았어요. 두 글을 함께 보여 드려요.', memoTheirs: '저장된 글', memoMine: '내 글', memoKeep: '내 글로 저장',
      coTeach: '복수교사 배정하기', merge: '동일교시 합반배정', mergeList: '합반목록', mergeNone: '이번 주에는 합반 수업이 없어요.', mergePick: '함께 수업할 학급',
      mergeNoOther: '같은 교시에 다른 학급 수업이 없어요.', coDone: '복수교사를 배정했어요.', mergeDone: '합반으로 배정했어요.', busy: '수업 있음'
    },

    /* 주간 시간표 · 백업하기 · 불러오기 (step 3 part 6; exchange-20). 「백업하기」 · 「불러오기」 are 컴시간's own words. */
    backup: {
      save: '백업하기', load: '불러오기', file: '주간시간표 백업', saved: '백업 파일을 저장했어요.', loaded: '백업한 시간표를 불러왔어요.',
      at: '백업 시점', span: '바뀌는 날짜', dates: '요일별시수 · 일일 일과시간 · 휴업일', count: count => n(count, '건'),
      noUndo: '바뀌는 수업이 3,000개를 넘어서, 불러온 뒤에는 되돌리기를 할 수 없어요.',
      why: { unread: '주간 시간표 백업 파일이 아니에요.', term: '다른 학기의 백업 파일이에요.',
        unknown: '이 학교에서 백업한 파일이 아니거나, 백업한 지 너무 오래된 파일이에요.',
        base: '백업한 뒤에 날짜등록이나 삭제, 기초시간표 반영을 해서 이 파일은 불러올 수 없어요.',
        teacher: name => (name ? name + ' 선생님이' : '백업에 있는 선생님이') + ' 지금 학교에 없어서 불러올 수 없어요.',
        conflict: '백업에 있는 수업이 지금의 시험 시간표, 교실 예약, 배정금지, 요일별시수와 맞지 않아서 이 파일은 불러올 수 없어요.' }
    },

    /* 일과 운영: 주간 시간표 */
    ops: {
      // 「몇일이후 알리미 미공개」 · 제한없음 are 컴시간's own words (exchange-06, week-01).
      hideAfter: '몇일이후 알리미 미공개', hideNone: '제한없음', hideDays: d => d + '일', hideSaved: '저장했어요.',
      first: '먼저 볼 것',
      firstCover: '처리할 보강', firstSwap: '처리할 수업교환',
      firstNone: '지금 먼저 볼 것은 없어요.',
      more: count => '외 ' + n(count, '건'),
      inGrid: '표에서 보기', toDesk: '수업교환 요청대장에서 보기',
      view: '보기', byClass: '학급', byTeacher: '교사', byRoom: '교실',
      which: '고르기',
      goDate: '날짜로 가기',
      noLessons: '이 학기에 아직 수업이 없어요. 「일과진행 → 기초시간표 반영하기」를 하면 여기에 나와요.',
      picked: '고른 수업', pickHint: '표에서 수업이나 빈 칸을 누르면 여기에 나와요.',
      teacher: '선생님',
      removedShort: '뺌 · 업로드 전',
      openCover: '보강 모집이 열려 있어요', hasCover: name => '보강이 배정된 수업이에요' + (name ? ' · 결강 교사: ' + name : ''),
      openSwap: '교환 요청이 열려 있어요',
      approvedWait: '정해진 요청이 업로드를 기다려요',
      general: '일반보강 배정하기', special: '특별보강 배정하기', coverCancel: '보강 취소', recruitStart: '모집 시작', edit: '수업 고치기', remove: '수업 빼기', add: '수업 넣기', restoreRow: '뺀 것 되돌리기',
      why: {
        request: '업로드를 기다리는 요청이 있는 수업은 고치거나 뺄 수 없어요.',
        recruiting: '이 수업은 이미 보강을 모집하고 있어요.',
        covered: '이 수업에는 보강이 배정돼 있어요.',
        locked: '이동금지 수업이에요. 「수동으로 수정하기」에서 이동금지를 풀 수 있어요.',
        block: '연속 수업 묶음이라 하나만 고칠 수 없어요.',
        past: '이미 지난 수업이에요.',
        changed: '이 수업의 변경을 먼저 업로드해 주세요.',
        noPlan: '수업을 고치는 일은 맡지 않았어요.'
      },
      editTitle: '수업 고치기', addTitle: '수업 넣기', removeTitle: '수업 빼기',
      day: '날짜', period: '교시', subject: '과목', room: '교실', klass: '반', absent: '결강 교사',
      clear: '겹치는 수업이 없어요',
      clashTeacher: (name, what) => name + ' 선생님은 그 시간에 ' + what + ' 수업이 있어요',
      clashClass: (klass, what) => klass + '은 그 시간에 ' + what + ' 수업이 있어요',
      clashRoom: (room, what) => room + '은 그 시간에 ' + what + ' 수업이 쓰고 있어요',
      weekdayOnly: '월요일부터 금요일, 학기 안의 날짜만 고를 수 있어요.',
      holiday: label => '휴업일' + (label ? ' · ' + label : ''),
      save: '저장', saved: '저장했어요.',
      removeDo: '빼기', removedDone: '수업을 뺐어요.',
      needFields: '과목, 선생님, 교실을 모두 넣어 주세요.'
    },

    /* 결강과 보강 (step 3, part 3). The names of buttons, lists and columns are 컴시간's. */
    cover: {
      teacher: '보강교사', none: '배정하지 않음', freeOnly: '수업없는 교사만', roomFreeOnly: '빈강의실만', counted: '특별보강으로 치기',
      assign: '배정하기', assigned: '보강을 배정했어요.', cancelled: '보강을 취소했어요.',
      later: '보강을 배정한 뒤 수업이 다시 바뀌어 보강을 취소할 수 없어요.',
      pickTeacher: '선생님을 골라 주세요.',
      count: c => c + '회', nameOnly: '이름만 있음',
      why: { lesson: '그 시간에 다른 수업이 있어요.', booking: '그 시간에 교실 예약이 있어요.', forbid: '그 시간에 배정금지예요.', leave: '휴직', room: '그 시간에 쓰고 있는 교실이에요.', busy: '그 시간에 다른 일이 있어요.' },
      refused: { teacher: '이 선생님은 그 시간에 다른 수업이 있어요.', room: '이 교실은 그 시간에 쓰고 있어요.', cover: '이 수업에는 이미 보강이 배정돼 있어요.', leave: '휴직 중인 선생님이에요.', same: '지금과 같아요.' },
      forbidTitle: '확인해 주세요', forbidLine: '이 선생님은 그 시간에 배정금지로 표시돼 있어요.', force: '그대로 배정',
      refusedTitle: '배정하지 못했어요',
      started: count => '모집을 시작했어요. 알린 선생님 ' + n(count, '명'), ended: '모집을 끝냈어요.', endRecruit: '모집 끝내기', told: count => '알린 선생님 ' + n(count, '명'),
      process: '처리', processed: '보강을 배정했어요.',
      // 삭제 목록 · 미배정학급 목록 (week-12)
      removed: '삭제 목록', unassigned: '미배정학급 목록', noLines: '없음',
      head: { day: '일자', teacher: '교사', subject: '과목', klass: '학급', period: '교시' },
      back: '원래교시로 재배정', toCell: '고른 칸에 배정', drop: '목록에서 삭제', restore: '원래 기초시간표 복원하기', lists: '목록 작업',
      backDone: '수업을 원래 교시에 다시 넣었어요.', dropDone: '목록에서 지웠어요.',
      tickFirst: '먼저 줄을 골라 주세요.', tickOne: '줄 하나를 고르고 표에서 빈 칸을 먼저 눌러 주세요.', tickUnassigned: '미배정학급 목록에서 줄 하나를 골라 주세요.',
      restoreTitle: '원래 기초시간표 복원하기',
      restoreWhat: { klass: '이 반의 이번 주', day: '이 날짜', period: '이 교시' }, restoreScope: '범위',
      restoreDo: '복원', restoreDone: (back, gone) => '기초시간표로 되돌렸어요. 다시 넣은 수업 ' + n(back, '개') + ', 뺀 수업 ' + n(gone, '개'),
      restoreNone: '되돌릴 것이 없어요.', left: '그대로 둔 칸',
      restoreWhy: { weeks: '날짜등록을 하지 않은 주예요.', base: '되돌릴 기초시간표가 없어요.' },
      leftWhy: { cover: '보강이 있어요.', swap: '수업교환을 한 수업이에요.', taught: '지난 수업 표시가 있어요.', taken: '지금 다른 수업이 있어요.' },
      // 일괄 배정하기 (cover-10)
      batch: { day: '날짜', grades: '학년', periods: '교시', subject: '과목', to: '배정', homeroom: '담임에게', subjectTeacher: '교과 교사에게', all: '모든 교사에게',
        keep: '과목 그대로', study: '자습', preview: '미리 보기', run: '일괄 배정', will: '배정할 수업', left: '빼는 수업', from: '부터', until: '까지',
        head: { period: '교시', klass: '학급', now: '지금', next: '배정' },
        why: { homeroom: '담임이 없는 반이에요.', subject: '그 반에 그 과목을 가르치는 선생님이 없어요.', taken: '선생님에게 그 시간에 다른 수업이 있어요.', same: '바뀌는 것이 없어요.',
          later: '보강 뒤에 다시 바뀐 수업이에요.', changed: '업로드를 기다리는 수업이에요.', cover: '보강이 있는 수업이에요.' },
        allGrades: '「모든 교사에게」는 모든 학년을 골라 주세요.', none: '이 범위에 배정할 수업이 없어요.', done: count => '수업 ' + n(count, '개') + '를 배정했어요.', needSubject: '과목을 골라 주세요.' },
      // 특별보강 일괄배정 (cover-10)
      table: { klass: '학급', cell: '칸 배정', run: '일괄 배정하여라', save: '현재 일괄배정 저장', load: '일괄배정 가져오기', clear: '칸 비우기', filled: count => '고른 칸 ' + n(count, '개'),
        saved: '표를 파일로 저장했어요.', unread: '파일을 읽지 못했어요.', loaded: (ok, miss) => '가져온 칸 ' + n(ok, '개') + ', 이번 주와 맞지 않는 칸 ' + n(miss, '개'),
        noFile: 'Windows 앱에서는 아직 파일로 저장하거나 가져올 수 없어요.', none: '먼저 칸을 눌러 선생님을 골라 주세요.', done: count => '수업 ' + n(count, '개') + '를 배정했어요.',
        file: '특별보강 일괄배정' },
      // 수업없는 교사열람 (week-07)
      free: { day: '날짜', period: '교시', run: '연속시수', mode: '열람', free: '수업없는 교사 열람', busy: '수업있는 교사 열람', rooms: '수업없는 강의실 열람', picked: '지정교사만 열람',
        teacher: '교사', room: '강의실', noTeacher: '해당하는 선생님이 없어요.', noRoom: '해당하는 강의실이 없어요.', pick: '교사 지정', pickTitle: '지정교사 고르기', forbid: '배정금지' },
      // 특별보강 교사목록 (cover-08)
      list: { from: '시작일', to: '종료일', none: '이 기간에는 보강이 없어요.', totals: '교사별 보강 횟수', uncounted: '치지 않음',
        head: { teacher: '보강교사', day: '일자', period: '교시', klass: '학급', subject: '과목', absent: '결강 교사', count: '횟수' } }
    },

    /* 일과 운영: 요청 처리 */
    desk: {
      todo: '처리할 요청', waiting: '기다리는 요청', ended: '끝난 요청',
      emptyAll: '아직 요청이 없어요.', emptyTodo: '지금 처리할 요청이 없어요.', emptyWaiting: '기다리는 요청이 없어요.',
      noTeacher: '모집 전', toDecide: '처리할 차례', toConfirm: '처리 기다림',
      meta: (reason, who, when) => [reason ? '사유: ' + reason : '', who ? '요청한 사람: ' + who : '', when].filter(Boolean).join(' · '),
      waitOther: '상대 선생님의 답을 기다리고 있어요.',
      taken: name => name + ' 선생님이 맡기로 했어요.',
      clear: '두 선생님, 반, 교실 모두 겹치지 않아요',
      endedMore: count => '끝난 요청 ' + n(count, '건') + ' 보기', endedLess: '끝난 요청 접기',
      requester: '요청한 사람', substitute: '맡는 선생님',
      needTeacher: '선생님을 골라 주세요.'
    },

    /* 일과 운영: an earlier version's leftover differences (주간 시간표) */
    pub: {
      left: count => '아직 올리지 않은 변경 ' + n(count, '건'),
      upload: '업로드', from: '시작', to: '끝',
      head: { day: '날짜', klass: '반', period: '교시', now: '지금', next: '바꾼 뒤' },
      none: '(없음)', gone: '(수업 없어짐)',
      held: count => '요청이 진행 중이어서 남는 변경 ' + n(count, '건'),
      done: count => '변경 ' + n(count, '건') + '을 업로드했어요.',
      gradeOf: g => g + '학년'
    },

    /* 일과 운영: 수업 시수 */
    hours: {
      range: '기간', cumulativeFrom: '누계 시작', grade: '학년', allGrades: '전체', run: '계산',
      classSubject: '반 · 과목', teacher: '선생님', period: '기간 시수', cumulative: '누계',
      hint: '기간을 정하고 [계산]을 누르면 반 · 과목별, 선생님별 시수가 나와요.',
      total: '모두',
      noneDay: '이날에는 수업이 없어요.',
      exported: '파일을 저장했어요.', exportOff: '파일 저장은 Teacher Manager 창에서만 돼요.'
    },

    /* 일과 운영: 작업 기록 */
    log: {
      empty: '아직 작업 기록이 없어요.',
      action: {
        added: '수업 넣음', updated: '수업 고침', remove: '수업 뺌', dailyBatch: '여러 수업 넣음', publish: '업로드', restore: '되돌림', term: '학기 만듦',
        swap: '수업교환 신청', cover: '보강 요청', recruit: '보강 모집', claim: '보강 맡기', reply: '답', withdraw: '취소', decide: '결정',
        coverSet: '보강 배정', coverBatch: '일괄 배정하기', coverCancel: '보강 취소', recruitStart: '모집 시작', lessonBack: '원래교시로 재배정', lessonDrop: '목록에서 삭제',
        weekRestore: '원래 기초시간표 복원하기', coverProcess: '보강 처리',
        dayHoursSet: '요일별시수 변경', dayTimesSet: '일일 일과시간 변경', dateCopy: '요일간 수업교환', periodMove: '교시간 수업교환', periodOrder: '수업교시 변경',
        classSwap: '동일교시 학급교환', dayCoTeach: '복수교사 배정', dayMerge: '동일교시 합반배정', holiday: '휴업일 등록', bell: '일과시간 변경', bellTable: '일과시간 변경',
        backupLoad: '시간표 백업 불러오기',
        process: '수업교환 처리', swapNow: '바로 교환', swapCancel: '완료한 교환 취소', offer: '가능한 교환 알림', weekMark: '이동금지 · 배정금지',
        calendarApply: '날짜에 적용', baseApply: '기초시간표 반영하기', weekRegister: '날짜등록', weekRemove: '날짜등록 삭제', neisApply: '나이스에서 가져옴', actual: '지난 수업 표시', examJointPublish: '시험과 함께 업로드', examPublish: '감독표 업로드',
        grant: '담당자 지정', revoke: '권한 회수'
      },
      admin: '학교 관리자 계정에서는 담당자 지정 기록만 볼 수 있어요.', allGrades: '전 학년', roles: '담당자 지정 기록',
      decided: { swapApproved: '수업교환 처리', coverApproved: '보강 확정', rejected: '요청 반려' },
      mark: m => [m.kind === 'move' ? '이동금지' : '배정금지', m.on ? '' : '풀기'].filter(Boolean).join(' '),
      lessons: count => '수업 ' + n(count, '개'),
      reason: r => '사유: ' + r,
      undo: '되돌리기', undone: '되돌렸어요.',
      undoAsk: count => '고른 작업 ' + n(count, '건') + '을 되돌릴까요?',
      all: '전체 선택', pick: '되돌릴 작업으로 고르기',
      linked: count => '이어진 작업 ' + n(count, '건') + '도 함께 되돌려요',
      unlinked: count => '함께 되돌려야 하는 작업 ' + n(count, '건') + '도 선택을 풀었어요.',
      cannot: '되돌릴 수 없어요. 그 뒤에 같은 수업이 또 바뀌었거나 이미 되돌렸어요.',
      changed: '그 사이에 작업 기록이 바뀌었어요. 다시 골라 주세요.',
      read: '읽음', unread: '읽지 않음',
      reversed: '되돌린 기록'
    },

    /* 시간표 편성 */
    plan: {
      steps: [['학기', '학년도 · 학기 · 기간'], ['일과 시간 · 휴업일', '교시 시각, 쉬는 날'], ['시수표', '누가 어느 반에 몇 시간'], ['기초 시간표', '요일과 교시에 놓기'], ['날짜등록 → 기초시간표 반영하기', '선생님들에게 보이기']],
      stepNo: i => (i + 1) + '단계', stepDone: '✓ 끝남',
      gradeOf: g => g + '학년', allGrades: '전체',
      /* 기본사항 등록: the school year and its two terms (planning-01, -02) */
      yearCard: '학년도', yearMake: '학년도 만들기', yearMade: '학년도를 만들었어요.',
      yearName: y => y + '학년도', yearNone: '아직 없음',
      split: '2학기 준비 시작일', splitSave: '저장', splitSaved: '2학기 준비 시작일을 바꿨어요.',
      splitBusy: '수업 · 휴업일 · 예약이 이미 있는 날은 다른 학기로 옮길 수 없어요.',
      splitBad: y => '2학기 준비 시작일은 ' + y + '년 3월 2일부터 ' + (y + 1) + '년 2월 사이의 날이어야 해요.',
      yearHas: '이 학년도는 이미 있어요.',
      /* 교사별시수표 불러오기 (planning-08) */
      drop: '교사별시수표 엑셀 파일을 끌어다 놓기', dropBusy: '파일을 읽는 중…',
      loaded: '불러온 시수표',
      loadHead: { term: '학기', file: '파일', rows: '행', teachers: '교사', subjects: '과목', hours: '시수 합계', at: '불러온 때' },
      loadNone: '아직 없음',
      loadTile: { read: '읽은 행', unread: '못 읽은 행', teachers: '교사', hours: '시수 합계' },
      unread: '못 읽은 행', badHead: { row: '행', column: '열', value: '적힌 값', why: '까닭' },
      rowAt: n => n + '행', columnAt: (letter, name) => letter + '열' + (name ? ' ' + name : ''), blank: '빈칸',
      column: { serial: '순', teacher: '교사명', subject: '정식 과목명', short: '단축과목명' },
      bad: {
        'serial/empty': '순번이 비어 있어요.', 'teacher/empty': '교사명이 비어 있어요.', 'subject/empty': '과목명이 비어 있어요.',
        'hours/number': '시수가 숫자가 아니에요.', 'hours/range': '시수는 40시간을 넘을 수 없어요.',
        'hours/duplicate': '이 교사의 같은 반 · 같은 과목이 위 행에 이미 있어요.',
        'hours/taken': '이 수업은 합반 수업으로 시수표에 이미 있어요.',
        text: '쓸 수 없는 글자가 있어요.'
      },
      replaces: half => half + '학기에 전에 불러온 시수표는 모두 지워집니다.',
      unplaces: n => '기초 시간표에 놓은 수업 ' + n + '시간이 자리를 잃어요.',
      loadCancel: '취소', loadGo: '실행', loadDone: '시수표를 불러왔어요.',
      fileBad: '파일을 읽지 못했어요.', fileLocked: '암호가 걸린 파일이라 열 수 없어요. 암호를 풀고 저장해서 다시 넣어 주세요.', fileKind: 'xlsx, xlsm, xls, csv 파일만 불러올 수 있어요.', fileBig: '파일이 너무 커요.',
      fileShape: '이 파일에서 학년과 반이 적힌 열을 찾지 못했어요.', fileEmpty: '읽을 행이 없어요.',
      /* 시수표 등록부 (planning-09, -33) */
      regTeachers: '교사', people: n => n + '명', hoursOf: n => n + '시간',
      regHead: { no: '순', name: '성명', hours: '시수', subject: '과목' },
      full: '정식 과목명', short: '단축과목명', gradeHead: '학년', groupOf: g => g + '반',
      rowAdd: '행 추가', regSave: '저장', regSaved: '시수표에 저장했어요.',
      regSame: '같은 반 · 같은 과목이 두 행에 있어요.', regNone: '아직 시수표가 없어요.',
      status: '시수표 배정현황', sumDay: '계(요일별시수)', sumTable: '계(시수표)',
      /* 요일별 시수 (planning-10) */
      maxPeriods: '최대수업교시', daySaved: '요일별 시수를 저장했어요.', dayOver: '하루 교시 수는 최대수업교시를 넘을 수 없어요.',
      /* 일과시간 등록 · 날짜등록 */
      term: '학기', termNew: '학기 만들기', termAdd: '새 학기 만들기',
      termName: t => t.year + '학년도 ' + t.half + '학기',
      current: '지금 보는 학기', show: '이 학기 보기',
      year: '학년도', half: '학기', half1: '1학기', half2: '2학기', start: '시작일', end: '종료일',
      startNote: 'Teacher Manager로 시간표를 운영하기 시작하는 날',
      termNote: '만든 뒤에는 기간을 바꿀 수 없어요. 다음 학기는 따로 만들어요.',
      termMade: '학기를 만들었어요.',
      termBad: {
        order: '종료일이 시작일보다 뒤여야 해요.',
        range: year => '기간은 ' + year + '년 3월 1일부터 ' + (year + 1) + '년 2월 말까지 안에 있어야 해요.',
        overlap: '이미 있는 학기와 기간이 겹쳐요.'
      },
      afterTerm: '학기를 만들면 여기에 일과 시간 · 휴업일 · 교실을 넣는 칸이 열려요.',
      bells: '일과 시간',
      first: '1교시 시작', lesson: '수업', rest: '쉬는 시간', lunchAfter: '점심', count: '교시 수',
      minutes: '분', afterPeriod: n => n + '교시 뒤', fillDo: '자동작성',
      lunchOf: g => g + '학년 점심', lunchNone: '없음',
      period: '교시', from: '시작', to: '끝',
      bellSave: '저장',
      bellSaved: '일과시간을 저장했어요.', bellSame: '바뀐 시각이 없어요.',
      bellBad: '시각은 08:50처럼 넣고, 앞 교시가 끝난 뒤에 다음 교시가 시작하게 해 주세요.',
      bellLate: '마지막 교시가 너무 늦게 끝나요. 23시 전에 끝나게 넣어 주세요.',
      bellPublished: '교시나 수업의 시각이 서로 겹쳐요.',
      wholeOnly: '전 학년 권한이 있어야 해요.',
      holidays: '휴업일', holidayNone: '넣은 휴업일이 없어요.', day: '날짜', label: '이름', add: '추가', remove: '삭제',
      holidayAdded: '휴업일을 넣었어요.', holidayRemoved: '휴업일을 뺐어요.',
      holidayBusy: '그날은 이미 휴업일이에요.',
      /* 날짜등록 (week-01, week-16) */
      reg: {
        from: '시작 주', to: '끝 주', go: '등록하기', done: '등록됨', off: 'O', offOf: day => day + ' 휴업일',
        count: n => '등록한 주 ' + n,
        unread: '학사일정을 읽지 못했어요.', reread: '다시 읽기',
        remove: '현재이후 삭제하기', removeFrom: '삭제 시작 주', removeGo: '삭제하기',
        result: { weeks: '등록한 주', off: '휴업일', added: '넣은 수업', unplaced: '넣지 못한 수업', bare: '반영된 기초시간표가 없는 주', gone: '삭제한 주', lessons: '삭제한 수업' },
        why: { registered: '이미 모두 등록한 주예요.', busy: '휴업일로 표시한 날에 이미 수업 · 감독 · 예약이 있어요.', invalid: '학기 안의 주를 골라 주세요.',
          weeks: '그 주부터는 등록한 주가 없어요.', started: '이미 시작한 주는 삭제할 수 없어요.',
          used: '교환 · 보강이 있거나 직접 고친 수업이 있는 주는 삭제할 수 없어요.' }
      },
      rooms: '교실', roomNone: '넣은 교실이 없어요.', roomName: '이름', capacity: '정원', capacityOf: c => '정원 ' + c + '명', roomAdded: '교실을 넣었어요.',
      roomSame: '같은 이름의 교실이 이미 있어요.', needAll: '빈 칸을 모두 채워 주세요.',
      /* 시수표 */
      demandNone: '아직 시수표가 없어요. [수업 추가]로 누가 어느 반에서 몇 시간 가르치는지 넣어 주세요.',
      baseNoDemand: '아직 시수표가 없어요.',
      subject: '과목', teacher: '교사', sum: '계', classTotal: '반 합계',
      addLesson: '수업 추가', paste: '엑셀에서 붙여 넣기',
      klass: '반', klassHint: '반 번호 (합반이면 1,2처럼 쉼표로)', hours: '주당 시수', room: '교실', size: '학생 수 (합반)',
      mates: '함께 가르치는 선생님', matesHint: '없음',
      blocks: '연속 수업', blocksOf: n => n ? '2시간씩 ' + n + '번' : '없음',
      sync: '같은 시간에 하는 수업 묶음', syncHint: '묶음 이름 (같은 이름끼리 같은 시간에 놓여요)',
      special: '특별실', specialHours: '특별실 시수',
      placed: (assigned, hours) => '놓음 ' + assigned + ' / ' + hours,
      over: n => '놓은 자리가 시수보다 ' + n + '시간 많아요.',
      condNote: n => '조건을 바꾸면 이 수업의 놓은 자리 ' + n + '시간이 기초 시간표에서 빠져요. 시수만 바꾸면 그대로 있어요.',
      demandSave: '저장', demandSaved: '시수표에 저장했어요.', demandAdded: '수업을 넣었어요.',
      demandRemove: '이 수업 빼기', demandRemoved: '시수표에서 뺐어요.', removeNote: n => '빼면 기초 시간표에 놓은 ' + n + '시간도 함께 빠져요.',
      demandDup: '같은 반 · 과목 · 교사의 수업이 이미 있어요.', demandFixed: '이동금지한 수업이 있어 바꿀 수 없어요. 「수동으로 수정하기」에서 먼저 이동금지를 풀어 주세요.',
      pasteHint: '엑셀에서 복사해 여기에 붙여 넣어 주세요. 한 줄에 「학년 · 반 · 과목 · 교사 · 시수 · 교실」 여섯 칸을 넣어도 되고, 학년 줄과 반 번호 줄이 위에 있는 교사별 시수표를 통째로 넣어도 돼요.',
      pasteMore: n => '그 밖에 ' + n + '줄이 더 있어요.', pasteStopped: n => n + '줄까지 넣고 멈췄어요.',
      pastePreview: '미리 보기', pasteRead: n => '읽은 줄 ' + n, pasteAdd: n => '새로 넣을 줄 ' + n, pasteSkip: n => '넘어갈 줄 ' + n,
      pasteIssue: { gap: '순번이 비어 있어요', ambiguous: '이름이 같은 선생님이 둘 이상이에요', missing: '없는 선생님이거나 빠진 칸이 있어요', duplicate: '이미 있는 수업이에요', conflict: '다른 줄과 겹쳐요', capacity: '교실 정원을 넘어요', stale: '선생님 정보가 바뀌었어요' },
      rowNo: n => n + '째 줄', pasteGo: n => n + '줄 가져오기', pasted: n => n + '줄을 시수표에 넣었어요.', pasteNone: '읽을 줄이 없어요.',
      /* 기초 시간표 */
      baseStage: applied => applied ? '기초 시간표 · 반영함' : '기초 시간표 · 아직 반영하지 않음',
      unplaced: '아직 못 놓은 수업', unplacedNone: '모든 수업을 놓았어요.',
      run: n => n + '시간 연속', left: n => '남은 ' + n,
      cant: { teacher: '교사 수업', group: '학급 수업', room: '교실 사용', block: '배정금지', temp: '임시금지', locked: '이동금지 수업', hours: '요일별 시수 밖', short: '교시가 모자람' },
      /* 손으로 짜기 (planning-20 … -23): the three marks are 컴시간's */
      markWord: { manual: '이동금지', batch: '이동금지', temporary: '임시금지' },
      forbidWord: '배정금지', tempWord: '임시금지', twice: '중복교시',
      markTip: { manual: '자동으로 배정할 때 이 표시가 있는 수업은 옮기지 않아요.', batch: '일괄 배정한 수업이에요. 자동으로 배정할 때 옮기지 않아요.',
        forbid: '이 표시가 있는 칸에는 수업을 놓을 수 없어요.', temporary: '이 표시는 시간표를 짜는 동안에만 유지돼요.' },
      move: '옮기기', moveStop: '옮기기 그만', movedOne: '옮겼어요.', moveTitle: '수업 옮기기', putTitle: '수업 넣기',
      moveWhat: '수업', moveTo: '갈 칸', moveThere: '그 칸의 수업', withOthers: n => '함께 움직일 수업 ' + n,
      moveSwap: '함께 옮기기', moveOut: '빼고 옮기기', putOut: '빼고 넣기', swapNo: '그 칸의 수업은 이 수업이 있던 칸으로 갈 수 없어요.',
      slot: (weekday, period) => '월화수목금'[weekday - 1] + period,
      markOn: { manual: '이동금지를 걸었어요.', temporary: '임시금지를 걸었어요.', forbid: '배정금지를 걸었어요.' },
      markOff: { manual: '이동금지를 풀었어요.', temporary: '임시금지를 풀었어요.', forbid: '배정금지를 풀었어요.' },
      markSet: { manual: '이동금지', temporary: '임시금지', forbid: '배정금지', none: '금지 풀기' },
      /* 이동/배정금지 */
      markKind: '걸 표시', markKinds: { assign: '이동금지 · 배정금지', temp: '임시금지' },
      markHead: { mark: '표시', name: '성명', count: '금지' },
      dayTip: '그날 전체에 표시해요.', periodTip: '모든 요일의 이 교시에 표시해요.',
      tempClear: '임시금지 풀기', tempAll: '모든 교사', tempNone: '임시금지가 없어요.', tempDo: '풀기', tempCleared: n => '임시금지 ' + n + '개를 풀었어요.',
      /* 일괄 배정하기 (planning-11) */
      batchSlot: '요일 · 교시', batchLessons: '반별 수업', batchDo: '일괄 배정', batchCount: n => '일괄 ' + n,
      batchSlotFirst: '먼저 요일과 교시를 골라 주세요.', batchNone: '일괄 배정할 수업이 없어요.',
      batchHead: { klass: '반', subject: '과목', teacher: '교사', result: '결과' }, batchCan: '배정할 수 있음',
      batchWhy: { teacher: '교사 수업과 겹침', group: '학급 수업과 겹침', room: '교실이 쓰임', student: '학생이 겹침', capacity: '교실 정원', block: '배정금지 또는 임시금지', period: '요일별 시수 밖', placed: '이미 배정됨' },
      batchApply: n => n + '개 반 배정', batchDone: n => n + '개 반에 배정했어요.',
      /* 특별작업 (step 2, part 3; planning-13, -17, -18, -19, -31, -32, week-19, -28): the names are 컴시간's */
      lostPlace: n => '기초 시간표에 놓은 수업 ' + n + '시간이 자리를 잃어 미배정이 됐어요.',
      klassHead: '반', virtualOf: g => g + '반(가상)',
      consecCard: '연속수업 등록부', consecRuns: '연속시수', consecMixed: '반마다 다름', consecSaved: '연속시수를 저장했어요.',
      syncCard: '동시수업 등록부', syncHead: { name: '그룹', count: '수업', hours: '시수', runs: '연속' }, syncAdd: '그룹 추가', syncName: name => name + ' 그룹',
      syncLesson: '수업', syncSaved: '동시수업 등록부에 저장했어요.', syncRemove: '그룹 지우기', syncRemoved: '그룹을 지웠어요.',
      syncNeed: '두 반 이상의 수업을 골라 주세요.', syncClash: '한 교사가 이 그룹에 두 번 들어 있거나, 이미 다른 그룹에 든 수업이에요.', syncNone: '아직 동시수업이 없어요.',
      sroomCard: '특별실', sroomHead: { name: '특별실명', count: '수업', twice: '중복' }, sroomYes: '있음', sroomName: '특별실명', sroomIn: '등록한 수업',
      sroomUse: '배정', sroomSaved: '특별실 등록부에 저장했어요.', sroomOther: '이 수업은 이미 다른 특별실을 써요.', sroomNone: '아직 특별실이 없어요.',
      sroomEmpty: '등록한 수업이 없어요.', sroomNameFirst: '먼저 특별실명을 넣어 주세요.', roomTwice: '교실 중복',
      multiDo: '복수교사 배정하기', multiNone: '복수교사 수업이 없어요.', multiOff: '복수교사 풀기', multiSaved: '복수교사를 배정했어요.', multiOffDone: '복수교사를 풀었어요.',
      multiSame: '이미 이 수업을 가르치는 교사예요.',
      tool: '도구', tools: { handover: '시수 넘기기', subject: '과목 바꾸기', merge: '합반', daySwap: '요일간 맞교환하기', periodSwap: '교시간 맞교환하기' }, toolGo: '처리하기',
      taker: '가져갈 교사', takeHours: '가져갈 시수', handDone: n => n + '시간을 넘겼어요.', handNeed: '가져갈 교사를 고르고 가져갈 시수를 넣어 주세요.',
      handClash: '가져갈 교사가 이미 이 수업을 함께 가르치거나, 고교학점제 강좌의 수업이에요.',
      newSubject: '변경할 과목', subjDone: '과목을 바꿨어요.', subjNeed: '행을 고르고 변경할 과목을 넣어 주세요.', subjClash: '그 교사가 그 반에서 이미 같은 과목을 가르쳐요.',
      mergeDone: '합반했어요.', mergeNeed: '같은 과목의 반을 둘 이상 골라 주세요.', mergeClash: '시수가 같고 동시수업 그룹에 들지 않은 수업만 합반할 수 있어요.',
      mergeOff: '합반 풀기', mergeOffDone: '합반을 풀었어요.', mergeOffNeed: '합반 수업 하나만 골라 주세요.',
      swapDays: '맞교환 요일', weekday: '요일', cell1: '교시1', cell2: '교시2', swapMoved: '옮긴 수업', swapLost: '미배정', swapDayNeed: '서로 다른 두 요일을 골라 주세요.', swapCellNeed: '서로 다른 두 칸을 골라 주세요.',
      classCard: '학급수', realCount: '실제학급수', virtualCount: '가상학급수', classSaved: '학급수를 저장했어요.', classBad: '가상학급수는 실제학급수가 있어야 넣을 수 있어요.',
      /* 작업기록 열람 (planning-27) */
      logHead: { at: '때', actor: '작업한 사람', what: '한 일' }, logNone: '아직 작업기록이 없어요.', logNow: '지금', logLines: n => n + '건',
      restore: '복원하기', restoreNote: '시수표, 놓은 수업, 금지 표시가 모두 이 시점으로 돌아가요.', restored: '복원했어요.',
      restoreClash: '이 시점이 지금의 일과시간이나 교실과 맞지 않아 복원하지 않았어요.',
      logAction: { year: '학년도 만들기', termSplit: '2학기 준비 시작일 변경', hoursLoad: '교사별시수표 불러오기', hoursSave: '시수표 등록부 저장', dayHours: '요일별 시수 저장',
        demand: '시수표 수정', demandRemove: '시수표 수정', demandImport: '시수표 붙여 넣기', placeBatch: '일괄 배정하기', autoPlan: '자동으로 채우기', tempClear: '임시금지 풀기',
        consecutive: '연속수업 등록', syncSet: '동시수업 등록', specialRoom: '특별실 등록', coTeach: '복수교사 배정하기', classCount: '학급수 저장',
        handover: '시수 넘기기', subjectChange: '과목 바꾸기', merge: '합반', split: '합반 풀기', daySwap: '요일간 맞교환하기', periodSwap: '교시간 맞교환하기',
        autoAssign: '자동배정', autoAdjust: '자동 조정', planReset: '배정초기화', planSave: '작업저장', planOpen: '작업열람 · 열기', planNew: '현재시간표로 새 시간표 만들기',
        bellTable: '일과시간 등록', weekRegister: '날짜등록', weekRemove: '날짜등록 삭제', baseApply: '기초시간표 반영하기',
        planRestore: '복원하기', block: '금지 표시', blockRemove: '금지 풀기', place: '배정', move: '배정이동', unplace: '배정삭제', lock: '금지 표시', other: '시간표 자료 변경' },
      logKind: { placed: '배정', moved: '배정이동', removed: '배정삭제' },
      logRows: n => '행 ' + n, logCells: n => n + '칸', logCount: (word, n) => word + ' ' + n, logWeeks: n => n + '주', logPeriods: n => n + '교시',
      logBack: when => when + ' 시점으로',
      weekdays: ['월', '화', '수', '목', '금'],
      placedOne: '놓았어요.', unplace: '빼기', unplaced1: '기초 시간표에서 뺐어요.',
      lock: '금지 표시', lockWord: { none: '없음', manual: '이동금지', temporary: '임시금지', batch: '이동금지 · 일괄 배정' },
      unitPanel: '놓은 수업', emptyPanel: '빈 칸',
      auto: '자동으로 채우기', autoScope: '범위', autoFill: '빈 곳만', autoRebuild: '금지 표시한 것만 두고 다시',
      autoPriority: '기준', autoSpread: '같은 과목이 하루에 몰리지 않게', autoLoad: '선생님 하루 수업 고르게', autoPeriods: '하루 교시 수',
      autoPreview: '미리 보기', autoApply: '적용', autoApplied: '기초 시간표에 적용했어요.',
      autoPlaced: n => '놓은 수업 ' + n, autoLeft: n => '못 놓은 수업 ' + n,
      autoLimited: '시간이 다 돼 멈췄어요.',
      autoNothing: '바뀌는 것이 없어요.',
      autoWhy: { teacher: '교사 수업과 겹침', group: '학급 수업과 겹침', room: '교실이 쓰임', student: '학생이 겹침', capacity: '교실 정원', block: '배정금지 · 임시금지', locked: '이동금지 수업이 자리를 차지함', limit: '시간이 다 됨', unavailable: '놓을 칸이 없음' },
      /* 배정검색(자동배정) (step 2, part 4; planning-14, -15, -16, -29). The names of the conditions and of the menu are 컴시간's. */
      search: {
        target: '배정할 수업', targets: { all: '미배정 수업 전체', consec: '연속수업', sync: '동시수업' },
        assign: '자동배정', rounds: '반복', roundsOf: n => n + '회', adjust: '자동 조정', adjustOne: '이 조건만 조정',
        card: '검색조건', head: { name: '조건', count: '교사 수', teacher: '교사', day: '요일', group: '학급', hours: '미배정 시수' },
        names: { unassigned: '미배정교사', sameBoth: '같은과목 같은교사 중복', sameSubject: '같은과목 다른교사 중복', sameTeacher: '다른과목 같은교사 중복',
          five: '5시간이상 배정교사', run5: '연속 5시간이상 배정', run4: '연속 4시간 배정', run3: '연속 3시간 배정', lunch: '점심시간 전후 연속배정' },
        noLunch: '일과시간에서 점심시간을 읽을 수 없어요.', none: '이 조건에 해당하는 교사가 없어요.', more: n => '외 ' + n + '행',
        placed: '배정한 시간', moved: '옮긴 수업', lost: '자리를 잃은 수업', left: '미배정 수업', before: '전', after: '후',
        whyPeriod: '요일별 시수 안에 놓을 칸이 없음',
        reset: '배정초기화', resetWhat: '초기화할 수업', resets: { auto: '자동배정한 수업', teacher: '한 선생님', consec: '연속수업', sync: '동시수업', sroom: '특별실 수업' },
        resetLocked: '이동금지 포함', resetDo: '초기화', resetCount: '뺀 수업', resetHours: '뺀 시간', resetKept: '남긴 이동금지 수업', needTeacher: '교사를 골라 주세요.',
        save: '작업저장', name: '이름', saveDo: '저장', saved: '저장했어요.', needName: '이름을 넣어 주세요.',
        sameName: '같은 이름의 시간표가 이미 있어요.', full: '저장한 시간표가 너무 많아요. 작업열람에서 하나를 삭제한 뒤 다시 저장해 주세요.',
        list: '작업열람', listHead: { name: '이름', at: '저장한 때', actor: '저장한 사람', left: '미배정' }, listNone: '아직 저장한 시간표가 없어요.',
        open: '열기', rename: '이름 바꾸기', remove: '삭제하기', opened: '저장한 시간표를 열었어요.', renamed: '이름을 바꿨어요.', removed: '삭제했어요.',
        removeAsk: '저장한 이 시간표를 삭제할까요?', openClash: '저장한 시간표가 지금의 일과시간이나 교실과 맞지 않아 열지 않았어요.',
        fresh: '현재시간표로 새 시간표 만들기', freshName: '지금 시간표를 저장할 이름', freshDo: '만들기', freshDone: '지금 시간표를 저장하고 새 시간표를 시작했어요.'
      },
      /* 기초시간표 반영하기 (planning-24 · 25 · 26) */
      applyDay: '반영 일자', applyGo: '반영하기', applied: '기초시간표를 반영했어요.',
      applyAdded: '새로 생기는 수업', applyUpdated: '바뀌는 수업', applyRemoved: '없어지는 수업', applyKept: '그대로 두는 수업',
      applyRange: '적용 범위', applyTo: day => day + '까지', applyOpen: '학기 끝까지',
      applyNothing: '바뀌는 것이 없어요.',
      applyConflict: '겹치는 것이 있어 적용할 수 없어요. 기초 시간표나 그 날짜의 수업 · 예약을 확인해 주세요.',
      applyNoWeeks: '반영 일자 뒤에 등록한 주가 없어요.',
      applyDayOut: (from, to) => '이 학기(' + from + ' – ' + to + ') 안에서 날짜를 골라 주세요.',
      applyRowTeacher: who => '시수표의 이 줄(' + who + ')에 배정된 선생님이 지금 학교 선생님 목록에 없어요.',
      applyRowCourse: who => '시수표의 이 줄(' + who + ')의 선택 과목 반이 바뀌었어요.',
      applyRooms: n => '교실 중복 ' + n + '곳', applyRoomsWhy: '교실이 중복된 기초시간표는 반영할 수 없어요.',
      roomHead: { day: '요일', period: '교시', room: '교실', count: '수업' },
      exTitle: n => '수업교환된 교시 ' + n,
      exHead: { now: '변경교시', teacher: '교사', subject: '과목', was: '변경전교시' },
      keepOn: '기 수업교환된 교시는 그대로 유지하고 적용한다.', keepOff: '기 수업교환된 교시를 무시하고 적용한다.',
      applyUnplaced: n => '넣지 못하는 수업 ' + n, applyUnplacedDone: n => '넣지 못한 수업 ' + n,
      applyRequests: n => '처리불가가 되는 요청 ' + n + '건', applyLeft: n => '미배정 시수 ' + n,
      histCard: '기초시간표 반영 내역', histNone: '아직 반영한 적이 없어요.',
      histHead: { day: '반영 일자', at: '반영한 때', actor: '반영한 사람', mode: '수업교환', count: '수업' },
      histKeep: '유지', histIgnore: '무시',
      histCount: (added, updated, removed) => '새로 ' + added + ' · 바뀜 ' + updated + ' · 없어짐 ' + removed
    },

    /* 선택 과목 반 */
    course: {
      roster: '학생 명렬', rosterCount: n => n + '명', rosterNone: '아직 학생이 없어요.',
      take: '전교생 명단에서 가져오기', takeNone: '전교생 명단에 이 학년 학생이 없어요.', takeDenied: '전교생 명단 담당자만 가져올 수 있어요.',
      paste: '명렬 붙여 넣기', pasteHint: '엑셀에서 반 · 번호 · 이름 세 칸을 복사해 붙여 넣어 주세요. 같은 반 · 번호가 이미 있으면 이름을 바꿔요.',
      pasteRead: n => n + '줄을 읽었어요.', pasteBad: n => '반 · 번호 · 이름을 읽지 못한 줄 ' + n + '개는 뺐어요.',
      pastePut: '넣기', pasted: n => '학생 ' + n + '명을 넣었어요.', pasteStop: n => n + '명까지 넣고 멈췄어요. ',
      pasteDup: '같은 반 · 번호가 두 번 있어요.',
      klass: (grade, group, n) => grade + '학년 ' + group + '반 · ' + n + '명', number: n => n + '번',
      list: '강좌', none: '아직 강좌가 없어요. [강좌 추가]로 과목 · 교사 · 정원 · 타임을 넣어 주세요.',
      add: '강좌 추가', edit: '강좌 고치기', subject: '과목', teacher: '교사', capacity: '정원', band: '타임', bandOf: b => '타임 ' + b,
      bandHint: '같은 타임의 강좌는 같은 시간에 열려요. 한 학생은 타임마다 한 강좌만 들어요.',
      save: '저장', saved: '강좌를 저장했어요.', needAll: '과목, 교사, 정원을 넣어 주세요.',
      bandFixed: '신청한 학생이 있는 강좌는 타임을 바꿀 수 없어요.', capacityLow: '배정된 학생보다 정원이 적어요.',
      counts: (enrolled, capacity, waiting, asked) => '배정 ' + enrolled + ' / ' + capacity + (waiting ? ' · 대기 ' + waiting : '') + (asked ? ' · 신청 ' + asked : ''),
      status: { requested: '신청', enrolled: '배정', waiting: '대기' },
      reason: { student: '같은 타임 다른 강좌에 배정됨', capacity: '정원이 참' },
      applicants: '신청한 학생', applicantsNone: '신청한 학생이 없어요.',
      withdraw: '신청 빼기', withdrawn: '신청을 뺐어요.',
      enroll: '신청 넣기', enrollPick: '반', enrollNone: '이 반에는 넣을 학생이 없어요.', enrollPut: n => n ? n + '명 신청 넣기' : '신청 넣기', enrolled: n => n + '명의 신청을 넣었어요.',
      enrollStop: (n, why) => n + '명까지 넣고 멈췄어요. ' + why, enrollDup: '이미 신청한 학생이에요.',
      assign: '반 배정', assigned: (enrolled, waiting) => '배정 ' + enrolled + '명 · 대기 ' + waiting + '명',
      demand: '시수표에 넣기', demandIn: '시수표에 있음', demandChanged: '시수표와 달라짐',
      demandHint: '배정된 학생으로 이 강좌의 수업을 시수표에 넣어요.', group: '대표 반', hours: '주당 시수', room: '교실',
      demandPut: '시수표에 넣기', demandAdded: '시수표에 넣었어요.', demandNeed: '대표 반, 주당 시수, 교실을 넣어 주세요.',
      demandNotReady: '배정된 학생이 없거나, 아직 배정하지 않은 신청이 있어요. 먼저 [반 배정]을 눌러 주세요.',
      demandRoom: '교실 정원보다 학생이 많아요.',
      demandNote: '고교학점제 강좌와 이어진 수업이에요.', demandStale: '강좌의 학생이나 내용이 바뀌었어요. 저장하면 지금 배정된 학생으로 맞춰요.'
    },

    /* 나이스에서 가져오기 */
    neis: {
      lead: '나이스에 올라온 학급 시간표에는 과목과 교실만 있어요. 수업마다 선생님을 골라 작업본에 넣어요.',
      read: '나이스에서 읽기', again: '다시 읽기', reading: '읽는 중…',
      fetched: time => time + '에 읽음', skipped: n => '읽지 못한 줄 ' + n + '개는 뺐어요.',
      state: { noKey: '나이스 키가 없어 읽을 수 없어요. 총괄 관리자가 넣어야 해요.', unsupported: '이 학교 종류의 시간표는 아직 읽을 수 없어요.',
        empty: '그 주에 나이스에 올라온 시간표가 없어요.', failed: '나이스에서 읽지 못했어요. 잠시 뒤 다시 눌러 주세요.' },
      otherWeek: (from, to) => '나이스에 올라온 가장 가까운 주예요: ' + from + ' – ' + to,
      head: ['날짜', '교시', '반', '과목', '교실', '선생님'],
      linked: '이미 들어 있음', blocked: '넣을 수 없음', outside: '학기 밖',
      blockedWhy: '작업본이나 공개본에 이미 있거나, 그 시간에 다른 수업 · 예약 · 휴업일이 있어요.',
      pickTeacher: '선생님 고르기', same: '선생님을 고르면 같은 반 · 과목의 수업도 같은 선생님으로 채워요. 그 시간에 수업이 있는 선생님은 채우지 않아요.',
      none: '넣을 수 있는 수업이 없어요.', left: n => '선생님을 고르지 않은 수업 ' + n + '개',
      busy: '그 시간에 수업이 있음', busyLeft: n => '그 시간에 수업이 있는 선생님을 고른 수업 ' + n + '개는 넣지 않아요.',
      put: n => n + '개 수업 넣기', done: n => n + '개 수업을 작업본에 넣었어요.', needPick: '넣을 수업의 선생님을 골라 주세요.',
      refused: '고른 선생님에게 그 시간 다른 수업이 있거나, 그 사이 시간표가 바뀌었어요. 선생님을 다시 고르거나 [다시 읽기]를 눌러 주세요.'
    },

    /* 시험감독: 고사 시간표 of the exam module (step 5, tt-exam-plan.js; the words both pages use are here too). 고사등록, 고사일, 혼합반 입력, 복도감독 … are 컴시간's names. */
    exams: {
      title: '고사 시간표', make: '고사등록', name: '고사명', day: '고사일', rename: '고사명 수정', remove: '고사 삭제',
      dayAdd: '고사일 추가', dayMove: '날짜 바꾸기', dayRemove: '고사일 삭제',
      none: '아직 등록한 고사가 없어요.', noDay: '고사일이 없어요.', reading: '고사 시간표를 읽는 중…', failed: '고사 시간표를 읽지 못했어요.', calendar: '휴업일을 확인하지 못했어요.',
      pick: '고사 고르기', grade: g => g + '학년',
      kind: { exam: '고사', study: '자율학습', lesson: '정규 수업', '': '빈칸' }, noSubject: '과목 없음',
      subjects: '과목', noSubjects: '시수표에 과목이 없어요.', typed: '직접 입력', add: '추가',
      start: '시작', end: '종료', usual: '일과시간으로', off: '응시하지 않는 반', offMark: list => list.join(' · ') + '반 제외', klass: n => n + '반',
      move: '교시 이동', moving: '옮길 칸 고르는 중', saving: '저장 중…', saved: '저장했어요',
      swapped: '두 칸을 서로 바꿨어요.', over: '시간이 겹치는 교시가 있어요.', timesGone: '따로 정한 시작 · 종료 시각은 지웠어요.',
      mixed: '혼합반 입력', mixedWith: '함께 응시하는 반', group: '반', clear: '전체삭제', clearAsk: n => '혼합반 ' + n + '쌍을 모두 삭제할까요?',
      hall: '복도감독', hallName: '복도명', hallRename: '복도명만 수정', room: '따로 보는 교실', roomName: '교실명', roomEnd: '종료 시각', period: '교시',
      del: '삭제', save: '저장',
      removeAsk: '이 고사를 삭제할까요?', noWayBack: '삭제하면 되돌릴 수 없어요.', removeWhat: (days, cells, up) => ['고사일 ' + days + '일', '채운 칸 ' + cells + '칸', up ? '업로드한 감독표 ' + up + '일치' : ''].filter(Boolean),
      dayAsk: '이 고사일을 삭제할까요?', dayWhat: n => '이 날짜에 채운 ' + n + '칸도 함께 삭제돼요.',
      leave: '저장하지 않고 닫을까요?', leaveGone: '입력한 내용이 사라져요.', stay: '계속 고치기',
      main: '정감독', sub: '부감독', goneToo: n => '감독 배정 ' + n + '곳도 함께 지웠어요.', clash: '시간이 겹치는 감독교사가 있어요.', busy: { lesson: '수업', duty: '다른 감독' },
      done: { make: '고사를 등록했어요.', rename: '고사명을 수정했어요.', remove: '고사를 삭제했어요.', dayAdd: '고사일을 추가했어요.', dayMove: '날짜를 바꿨어요.', dayRemove: '고사일을 삭제했어요.',
        move: '칸을 옮겼어요.', add: '추가했어요.', del: '삭제했어요.', name: '이름을 수정했어요.' },
      error: { stale: '그 사이에 고사가 바뀌었어요. 다시 읽었어요.', gone: '이미 삭제된 고사예요.', who: '감독 명단에 없는 이름이에요.', day: '이미 있는 고사일이에요.', name: '이미 있는 이름이에요.', pair: '이미 있는 혼합반이에요.', subject: '이미 고른 과목이에요.',
        span: '지난 학년도부터 다음 학년도까지의 날짜만 넣을 수 있어요.', time: '종료는 시작보다 늦어야 해요.', two: '서로 다른 두 반을 골라 주세요.',
        exams: '한 학년도에 고사를 60개까지 등록할 수 있어요.', dates: '고사일은 20일까지 넣을 수 있어요.', subjects: '한 칸에 과목을 8개까지 넣을 수 있어요.', hall: '복도감독은 25곳까지 넣을 수 있어요.',
        room: '따로 보는 교실은 25곳까지 넣을 수 있어요.', mixed: '혼합반은 200쌍까지 넣을 수 있어요.', ends: '종료 시각은 200개까지 넣을 수 있어요.',
        people: '이름은 400명까지 넣을 수 있어요.', links: '고사는 20개까지 연계할 수 있어요.', homeroom: '이 학년에는 지정된 담임 선생님이 없어요.', main: '학부모는 정감독을 맡을 수 없어요.', child: '자녀가 있는 학급이에요.', past: '이미 지난 날짜예요.',
        none: '감독교사 없음으로 설정한 자리예요.', full: '이 자리에는 감독교사를 더 넣을 수 없어요.', same: '이 뒤에 한 작업이 없어요.' }
    },

    /* 감독 배정 (step 5 part 2, tt-exam-duty.js). 감독인원, 배정 삭제, 감독교사 없음설정, 이동금지 해제 are 컴시간's names. */
    seats: {
      title: '감독 배정', reading: '감독표를 읽는 중…', failed: '감독표를 읽지 못했어요.', pageFailed: '감독 배정을 읽지 못했어요.', empty: '이 날짜에는 감독할 곳이 없어요.',
      count: '감독인원', of: n => '교사 ' + n + '명', study: '자율학습 감독1명 배정', change: '바꾸기',
      dropTwo: n => '부감독 배정 ' + n + '곳이 지워져요.', dropStudy: n => '자율학습의 부감독 배정 ' + n + '곳이 지워져요.',
      many: n => n + '곳 선택', choose: '여러 곳 선택', teacher: '감독교사', find: '선생님 찾기', none: '비어 있음', x: '감독교사 없음', lock: '이동금지',
      unknown: '이 날짜에 업로드된 수업 시간표가 없어요.', freeBad: '선생님 목록을 읽지 못했어요.', est: '이 교시의 시각이 아직 정해지지 않았어요.',
      why: { away: '감독제외', lesson: '수업', duty: '다른 감독', sub: '부감독만', child: '학생학급', homeroom: '담임학급', subject: '시험과목', again: '같은학급' },
      mark: { away: '이 시간에는 감독에서 제외되어 있어요.', sub: '부감독만 맡아요.', child: '자녀가 있는 학급이에요.', off: '감독 명단에서 선택되지 않았어요.', lesson: '이 시간에 수업이 있어요.', duty: '같은 시간에 다른 곳을 감독해요.', leave: '휴직 중인 선생님이에요.', gone: '이제 우리 학교에 없는 선생님이에요.' },
      clear: '배정 삭제', setNone: '감독교사 없음설정', unlock: '이동금지 해제',
      // part 4, with 컴시간's names
      move: '배정 이동', add: '배정 넣기', hand: '수동배정하기', reset: '배정 초기화', keep: { none: '전부 초기화', x: '감독없음만 유지', lock: '감독없음과 이동금지를 모두 유지' },
      moving: name => name + ' · 옮길 자리 고르는 중', next: '다음 빈 자리', full: '이 날짜에는 빈 자리가 더 없어요.', cleared: n => '지워지는 배정 ' + n + '곳',
      never: '업로드 전', uploaded: at => '업로드함' + (at ? ' · ' + at : ''), differs: n => '업로드 안 한 변경 ' + n + '곳', unfilled: n => '못 채움 ' + n + '곳', log: '작업기록',
      upload: '감독표 업로드', send: '업로드', changes: '바뀌는 내용', before: '지금', after: '바꾼 뒤', nobody: '감독이 바뀌는 선생님이 없어요.', same: '새로 업로드할 내용이 없어요.',
      state: { new: '업로드 전', changed: '바뀜', same: '업로드함', left: '고사일에서 빠짐' },
      done: { put: '감독교사를 배정했어요.', clear: '감독 배정을 삭제했어요.', none: '감독교사 없음으로 설정했어요.', unlock: '이동금지를 해제했어요.', set: '감독인원을 바꿨어요.', upload: '감독표를 업로드했어요.',
        move: '감독교사를 옮겼어요.', swap: '두 감독교사의 자리를 서로 바꿨어요.', add: '감독교사를 한 명 더 넣었어요.', reset: n => '감독 배정을 초기화했어요. ' + n + '곳을 지웠어요.',
        link: '시수누계 연계를 저장했어요.', lessonsOn: '수업을 감독 횟수에 넣었어요.', lessonsOff: '수업을 감독 횟수에서 뺐어요.' },
      // part 3: [자동배정], 이날 · 누계 (DUTY-DAY-WORD-01, owner 2026-12-28 「이날 · 누계로 바꿔」: the count of the exam date in view, not of today; 컴시간 says 오늘)
      today: '이날', total: '누계', apart: (duty, lesson) => '감독 ' + duty + ' · 수업 ' + lesson, parent: '학부모', parentGone: '이름이 지워진 학부모예요.',
      auto: '자동배정', start: '시작교사', emptyOnly: '빈 자리만', past: '이미 지난 날짜예요.', noStart: '감독 명단에 선택된 선생님이 없어요.',
      link: '시수누계 연계', noLink: '이전 고사가 없어요.', lessons: '수업을 감독배정으로 처리하기',
      result: '배정 결과', filled: n => n + '곳을 채웠어요.', places: n => n + '곳', noLessons: '수업 시간표 업로드 전',
      check: { empty: '못 채움', twice: '한 교시 두 곳', homeroom: '담임학급 배정교사', subject: '시험과목 배정교사', again: '같은학급 중복교사' }
    },

    /* 감독 명단 and 감독제외 (step 5 part 3, tt-exam-people.js), with 컴시간's names. */
    crew: {
      title: '감독 명단', reading: '감독 명단을 읽는 중…', failed: '감독 명단을 읽지 못했어요.', on: '감독', name: '성명', homeroom: '담임학급', subject: '과목', sub: '부감독만', away: '감독제외',
      add: '이름 추가', others: '앱 계정이 없는 교직원', parents: '학부모', child: '학생학급', leave: '휴직', noSubject: '시수표에 이 선생님의 과목이 없어요.',
      many: n => n + '명 선택', read: n => n + '명을 읽었어요.', choose: '여러 명 선택', count: n => n + '명', set: '감독제외 설정', clear: '감독제외 해제', copy: '감독제외 복사', period: '제외교시 설정', homerooms: '학급담임 배제', outGo: '제외하기',
      why: { trip: '출장', leave: '연가', manage: '관리', etc: '기타' }, periods: list => list.join('·') + '교시',
      from: '원본 날짜', to: '대상 날짜', all: '전체', doCopy: '복사', noCopy: '복사할 감독제외가 없어요.',
      paste: '붙여 넣기', fill: '학생학급 연속입력', fillGo: '채우기', first: '시작학급', last: '종료학급', unread: n => n + '줄을 읽지 못했어요.', badClass: '학생학급에는 우리 학교 반을 1-2처럼 적어 주세요.', twice: '같은 이름과 학급이 두 번 있어요.',
      done: { subject: '과목을 저장했어요.', set: '감독제외를 설정했어요.', clear: '감독제외를 해제했어요.', copy: '감독제외를 복사했어요.', period: '제외교시를 바꿨어요.', homeroom: n => '담임 선생님 ' + n + '명을 제외했어요.', parents: '학부모 명단을 저장했어요.' }
    },

    /* 인쇄, 엑셀 and 누적통계 of an exam (step 5 part 5, tt-exam-print.js). 인쇄(학급), 인쇄(교사), 인쇄(학부모) and 누적통계 are 컴시간's names. */
    examPrint: {
      menu: { class: '인쇄(학급)', teacher: '인쇄(교사)', parent: '인쇄(학부모)' }, title: { class: '감독 배정(학급)', teacher: '감독 배정(교사)', parent: '감독 배정(학부모)' },
      allDays: '모든 고사일', klass: '학급', time: '시각', room: '장소', preview: '미리 보기', pages: '인쇄할 쪽', failed: '인쇄할 표를 읽지 못했어요.',
      stats: '누적통계', sum: '합계', statsFailed: '누적통계를 읽지 못했어요.'
    },

    /* 작업기록 열람, 복원하기 and 이전고사에서 기초자료 가져오기 of an exam (step 5 part 4, tt-exam-log.js), with 컴시간's names. */
    examLog: {
      title: '작업기록 열람', head: { at: '때', who: '작업한 사람', what: '한 일', where: '내용' }, now: '지금', reading: '작업기록을 읽는 중…', failed: '작업기록을 읽지 못했어요.', lineGone: '이 작업기록이 남아 있지 않아 복원할 수 없어요.',
      restore: '복원하기', works: n => '이 뒤에 한 작업 ' + n + '건이 없어져요.', restored: '복원했어요.',
      left: n => '그때의 감독교사를 다시 넣을 수 없는 자리 ' + n + '곳은 비워 둬요.', parentsGone: '그때의 학부모 명단은 이미 지워져서 돌아오지 않아요.', to: when => when + ' 시점으로',
      cells: '고사 칸 수정', cellCount: n => n + '칸', pairs: n => n + '쌍', count: n => n + '개', rowDrop: '복도 · 교실 삭제', put: '감독 배정', people: '감독 명단 수정', nameDrop: '이름 삭제', parents: '학부모 명단', on: '켬', off: '끔', taken: '업로드 취소', other: '고사 자료 변경',
      bring: '이전고사에서 기초자료 가져오기', from: '가져올 고사', take: '가져오기', item: '항목', after: '가져온 뒤', out: '빠지는 것', brought: '기초자료 가져오기 결과', bringBad: '이전 고사를 읽지 못했어요.',
      items: { count: '감독인원', study: '자율학습 감독1명 배정', mixed: '혼합반', hall: '복도감독', room: '따로 보는 교실', guests: '직접 넣은 이름', sub: '부감독만', subjects: '과목', times: '따로 정한 시작 · 종료 시각' },
      away: n => '이제 우리 학교에 없는 선생님 ' + n + '명', ends: n => '종료 시각이 있는 교실 ' + n + '곳', goneToo: n => '감독 배정 ' + n + '곳도 함께 지워져요.'
    },

    /* 교실 예약 */
    room: {
      none: '등록된 교실이 없어요. 수업계(일과계) 선생님이 「기본사항 등록」에서 교실을 넣으면 여기에 나와요.',
      pick: '교실',
      capacity: count => '정원 ' + n(count, '명'),
      booked: '예약됨', mine: '내 예약', lesson: '수업',
      panel: '예약', panelHint: '빈 칸을 누르면 여기서 예약해요.',
      when: '때', repeat: '반복',
      once: '이번 한 번', weeks: w => w + '주 동안 매주',
      book: '예약', cancelBooking: '예약 취소',
      note: '매주 반복은 한 번에 16주까지 예약할 수 있어요. 그 시간에 수업이 있는 교실이면 예약을 보낼 때 알려 줘요.',
      legend: '누를 수 있는 칸 = 예약할 수 있는 시간 · 내 수업이나 감독이 있는 시간과 지난 날은 누를 수 없어요.',
      past: '지난 날은 예약할 수 없어요.',
      booked1: '예약했어요.', bookedN: count => n(count, '주') + ' 예약했어요.', cancelled: '예약을 취소했어요.',
      conflict: '그 시간에 그 교실에 수업이나 다른 예약이 있어요. 반복 예약이면 겹치는 주가 있어요.'
    }
  });
})();
