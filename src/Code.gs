/****************************************************************
 * 마니또 지피지기 v0.2.1
 * 구글 시트에 바인딩하는 Apps Script + 학생·담임용 웹앱
 *
 * 파일: Code.gs(이 파일), Index.html(웹앱 화면)
 *
 * 처음 한 번
 *  1) 'DB' 스프레드시트 > 확장 프로그램 > Apps Script
 *  2) Code.gs 내용 전체 교체, 파일 추가(+) > HTML > 이름 'Index' 로 Index.html 붙여넣기
 *  3) 시트 새로고침 > [마니또 관리] > ① 초기 설정 > 설정 탭에 교사 PIN 입력
 *     (학생 PIN은 첫 접속 때 학생이 직접 만듦. 나눠 주고 싶으면 ② PIN 일괄 발급)
 *  4) 배포 > 새 배포 > 웹 앱 (실행: 나 / 액세스: 학교 정책에 맞게) > URL을 학생에게 공유
 *  v0.1에서 올리는 경우: 코드를 바꾼 뒤 ① 초기 설정을 한 번 더 실행하면 새 탭과 열이 추가됨
 *
 * 회차마다
 *  ③ 새 회차 시작(배정 규칙 선택) > 1주 관찰(쪽지·맞히기) > ④ 작성 열기 > ⑤ 마감·결과 공개
 ****************************************************************/

const VERSION = '0.2.1';
const TZ = 'Asia/Seoul';

const SH = {
  CONFIG: '설정', STUDENTS: '학생명단', KEYWORDS: '키워드', ROUNDS: '회차', ASSIGN: '배정',
  RESP: '응답', GUESS: '추측', NOTES: '쪽지', TOBS: '담임관찰', RESULT: '결과', REPORT: '누적리포트', MATH: '규칙분석'
};

const HEAD = {};
HEAD[SH.CONFIG]   = ['항목', '값', '설명'];
HEAD[SH.STUDENTS] = ['번호', '이름', 'PIN', '성별', '생일(월)', 'MBTI', '활성', '비고'];
HEAD[SH.KEYWORDS] = ['ID', '영역', '키워드', '학생용 설명', '행특 표현 예시'];
HEAD[SH.ROUNDS]   = ['회차', '시작일', '작성 시작일', '마감일', '상태', '미션', '배정 규칙', '규칙 예외(건)'];
HEAD[SH.ASSIGN]   = ['회차', '관찰자번호', '관찰자', '마니또번호', '마니또', '확인시각'];
HEAD[SH.RESP]     = ['제출시각', '회차', '작성자번호', '작성자', '대상번호', '대상', '유형', '키워드ID', '키워드', '관찰 일화',
                     '작성시간(초)', '확인 필요', '제외'];
HEAD[SH.GUESS]    = ['시각', '회차', '추측자번호', '추측자', '추측번호', '추측'];
HEAD[SH.NOTES]    = ['시각', '회차', '보낸이번호', '보낸이', '받는이번호', '받는이', '내용', '공개'];
HEAD[SH.TOBS]     = ['날짜', '번호', '이름', '키워드ID', '키워드', '메모'];
HEAD[SH.RESULT]   = ['회차', '번호', '이름', '知己(%)', '知彼(%)', '지피지기 지수', '맞힌 수', '안 들킨 수', '보너스', '최종 점수', '순위',
                     '자기 묘사', '마니또 묘사(편)', '받은 묘사(편)'];
HEAD[SH.REPORT]   = ['번호', '이름', '참여 회차', '평균 지피지기', '평균 知己', '평균 知彼', '맞힌 마니또(누적)', '안 들킨 횟수(누적)',
                     '친구들이 본 나 (TOP 7)', '내가 본 나 (TOP 5)', '담임이 본 나 (TOP 5)',
                     '본인-친구 일치도', '담임-친구 일치도', '담임-본인 일치도', '공통 키워드', '강점 영역 (TOP 3)',
                     '관찰 일화 모음', '받은 칭찬 쪽지', '담임 관찰 메모', '행특 소재 문장', '확인 필요 제출',
                     'AI 프롬프트', '행특 초안', '담임 메모'];
// 결과·누적리포트·규칙분석은 프로그램이 통째로 다시 씀. 나머지는 사람이 고칠 수 있음

const STATUS = { OBSERVE: '관찰중', WRITE: '작성중', OPEN: '결과공개', STOP: '중단' };

const DEFAULT_CONFIG = [
  ['학급명', '2학년 O반', '웹앱 상단에 표시'],
  ['교사 PIN', '', '웹앱에서 번호 0과 이 PIN으로 담임 화면에 들어감 (6자리 이상 권장, 비워 두면 담임 화면 꺼짐)'],
  ['학생 PIN 직접 만들기', true, 'TRUE면 PIN 칸이 빈 학생이 첫 접속 때 스스로 4자리 PIN을 만듦. 모두 만든 뒤 FALSE로 바꾸면 더 안전. PIN을 잊은 학생은 학생명단에서 PIN 칸을 지우면 다시 만들 수 있음'],
  ['마니또 수', 2, '한 학생이 관찰할 친구 수 (모든 학생은 같은 수만큼 관찰받음)'],
  ['최소 선택', 3, '묘사할 때 최소로 골라야 하는 키워드 수'],
  ['최대 선택', 10, '묘사할 때 최대로 고를 수 있는 키워드 수'],
  ['관찰 기간(일)', 7, '회차 시작부터 작성 시작까지'],
  ['작성 기간(일)', 3, '작성 시작부터 마감까지'],
  ['영역 일치 점수', 0.5, '키워드는 다르지만 같은 영역일 때 주는 점수 (0~1)'],
  ['키워드 순서 섞기', true, '학생과 대상마다 영역 순서와 키워드 순서를 다르게 보여 줘 앞쪽 키워드 쏠림을 줄임'],
  ['맞히기 보너스', 3, '나를 관찰한 마니또를 1명 맞힐 때마다 최종 점수에 더하는 점수 (0이면 점수 반영 안 함)'],
  ['은신 보너스', 2, '내 마니또가 추측했지만 나를 못 맞혔을 때마다 더하는 점수 (0이면 점수 반영 안 함)'],
  ['쪽지 최대 개수', 3, '회차마다 마니또 1명에게 보낼 수 있는 칭찬 쪽지 수'],
  ['쪽지 즉시 배달', false, 'TRUE면 받는 즉시 볼 수 있음. FALSE면 결과 공개 때 배달 (그 전에 쪽지 탭에서 공개를 FALSE로 바꿔 숨길 수 있음)'],
  ['최소 작성 시간(초)', 20, '처음 저장까지 걸린 시간이 이보다 짧으면 확인 필요로 표시'],
  ['랭킹 공개 인원', 10, '0이면 전체 공개. 순위권 밖 학생은 본인 순위만 보임'],
  ['관찰자 공개', true, 'TRUE면 결과 공개 때 나를 관찰한 마니또와 쪽지 보낸 사람 이름 공개'],
  ['MBTI 학생 입력', true, 'TRUE면 학생이 웹앱에서 자기 MBTI를 입력할 수 있음'],
  ['성격 카드 공개', true, '학생 웹앱의 카드 탭 표시 여부'],
  ['담임 관찰 학생 공개', false, 'TRUE면 학생 성격 카드에 담임이 본 나 키워드도 표시'],
  ['행특 글자 수', 500, 'AI 행특 초안의 최대 글자 수 (공백 포함)'],
  ['AI 모델', 'claude-opus-5-5', 'AI 행특 초안에 쓸 Claude 모델'],
  ['자동 진행', false, 'TRUE면 매일 아침 날짜에 맞춰 작성 열기·마감을 자동 실행 (트리거 설치 필요)'],
];

const BAD_WORDS = ['씨발', '시발', 'ㅅㅂ', 'ㅆㅂ', '병신', 'ㅂㅅ', '개새', '존나', '좆', '꺼져', '닥쳐', '지랄', '죽어'];

/* ===================== 성격 키워드 100개 ===================== */
// [키워드, 학생용 설명, 행동특성 표현 예시]  영역별 10개
const KW_SRC = [
  ['배려·공감', [
    ['친절한', '누구에게나 상냥하게 대해요', '학급 구성원 누구에게나 친절하고 상냥한 태도로 대함.'],
    ['배려심 깊은', '다른 사람 입장을 먼저 생각해요', '타인의 입장을 먼저 헤아리고 배려하는 태도가 몸에 배어 있음.'],
    ['공감을 잘하는', '친구 기분을 잘 알아채고 함께 느껴요', '친구의 감정에 귀 기울이고 진심으로 공감하는 능력이 뛰어남.'],
    ['경청하는', '다른 사람 말을 끝까지 들어줘요', '상대의 말을 끝까지 경청하며 성의 있게 반응함.'],
    ['다정한', '말과 행동이 따뜻해요', '따뜻한 말과 행동으로 주변 친구들에게 편안함을 줌.'],
    ['친구를 잘 챙기는', '혼자 있는 친구에게 먼저 다가가요', '소외된 친구에게 먼저 다가가 함께하는 등 주변을 세심하게 챙김.'],
    ['도움을 잘 주는', '어려워하는 친구를 보면 먼저 도와줘요', '도움이 필요한 친구를 보면 자발적으로 나서서 도움을 줌.'],
    ['칭찬을 잘하는', '친구의 좋은 점을 잘 말해줘요', '친구의 장점을 발견하고 칭찬과 격려를 아끼지 않음.'],
    ['감사할 줄 아는', '고마운 마음을 잘 표현해요', '작은 도움에도 감사를 표현할 줄 아는 성숙한 태도를 지님.'],
    ['포용력 있는', '나와 다른 친구도 편하게 받아들여요', '자신과 생각이나 성향이 다른 친구도 너그럽게 받아들이는 포용력을 지님.'],
  ]],
  ['성실·책임', [
    ['성실한', '맡은 일을 꾸준히 열심히 해요', '모든 일에 성실하게 임하며 꾸준한 노력을 기울임.'],
    ['책임감 있는', '맡은 일은 끝까지 책임져요', '맡은 역할에 대한 책임감이 강하여 끝까지 완수함.'],
    ['약속을 잘 지키는', '한 번 한 약속은 꼭 지켜요', '친구 및 교사와의 약속을 소중히 여기고 성실히 지킴.'],
    ['꼼꼼한', '작은 부분까지 세심하게 챙겨요', '과제나 업무를 처리할 때 세부 사항까지 꼼꼼하게 확인함.'],
    ['시간을 잘 지키는', '늦는 일이 거의 없어요', '시간 약속을 철저히 지키며 규칙적인 생활 태도를 보임.'],
    ['끈기 있는', '어려워도 쉽게 포기하지 않아요', '어려운 과제 앞에서도 포기하지 않고 끝까지 해내는 끈기를 보임.'],
    ['계획적인', '미리 계획을 세워서 움직여요', '스스로 계획을 세우고 이에 따라 체계적으로 실천함.'],
    ['준비성이 철저한', '필요한 것을 미리 준비해 둬요', '수업과 활동에 필요한 준비물과 내용을 미리 철저히 준비함.'],
    ['정리정돈을 잘하는', '자리와 물건이 늘 깔끔해요', '자기 주변을 깔끔하게 정리정돈하며 공용 공간도 소중히 여김.'],
    ['자기관리를 잘하는', '생활 습관이 규칙적이에요', '학습과 생활 전반에서 스스로를 관리하는 능력이 우수함.'],
  ]],
  ['리더십·주도', [
    ['리더십 있는', '친구들을 잘 이끌어요', '모둠 활동에서 구성원을 이끌며 리더십을 발휘함.'],
    ['주도적인', '시키기 전에 스스로 해요', '누가 시키지 않아도 스스로 할 일을 찾아 주도적으로 실천함.'],
    ['솔선수범하는', '궂은일에도 먼저 나서요', '학급의 궂은일에 먼저 나서며 솔선수범하는 모습을 보임.'],
    ['결단력 있는', '고민될 때 빠르게 결정해요', '의견이 엇갈리는 상황에서 합리적으로 판단하고 결정을 내림.'],
    ['추진력 있는', '생각한 일을 바로 실행해요', '계획한 일을 과감하게 실행에 옮기는 추진력을 지님.'],
    ['의견을 잘 모으는', '여러 사람 생각을 잘 정리해요', '다양한 의견을 조율하여 합리적인 결론을 이끌어 냄.'],
    ['목표 의식이 뚜렷한', '하고 싶은 것이 분명해요', '자신의 목표를 분명히 세우고 이를 향해 꾸준히 노력함.'],
    ['자신감 있는', '자기 생각을 당당하게 말해요', '자신의 생각을 자신감 있고 당당하게 표현함.'],
    ['자기 주장이 뚜렷한', '자기 의견을 분명하게 밝혀요', '자신의 의견을 근거를 들어 분명하게 밝힐 줄 앎.'],
    ['모범이 되는', '친구들이 본받고 싶어 해요', '바른 생활 태도로 학급 친구들에게 모범이 됨.'],
  ]],
  ['탐구·사고', [
    ['호기심 많은', '궁금한 게 많고 잘 물어봐요', '새로운 것에 대한 호기심이 많아 질문하고 탐색하기를 즐김.'],
    ['탐구심 강한', '궁금한 건 끝까지 파고들어요', '궁금한 주제를 끝까지 파고드는 탐구심이 돋보임.'],
    ['논리적인', '말과 생각이 조리 있어요', '근거를 들어 논리적으로 생각하고 말하는 능력이 뛰어남.'],
    ['분석적인', '문제를 하나하나 따져 봐요', '복잡한 문제를 요소별로 나누어 분석적으로 접근함.'],
    ['집중력 좋은', '한 가지에 오래 몰입해요', '수업과 과제에 높은 집중력으로 몰입함.'],
    ['배우기를 좋아하는', '새로 배우는 걸 즐거워해요', '배움 자체를 즐기며 학습에 적극적으로 참여함.'],
    ['비판적으로 생각하는', '그냥 믿지 않고 따져 봐요', '정보를 그대로 받아들이지 않고 근거를 따져 비판적으로 사고함.'],
    ['아는 것이 많은', '여러 분야를 두루 잘 알아요', '폭넓은 독서와 관심으로 다양한 분야의 지식을 갖춤.'],
    ['깊이 생각하는', '한 번 더 생각하고 말해요', '사안을 깊이 있게 생각하고 성찰하는 사고력을 지님.'],
    ['문제 해결을 잘하는', '막히는 일도 방법을 찾아내요', '어려운 상황에서도 해결 방법을 찾아내는 문제 해결력이 우수함.'],
  ]],
  ['창의·표현', [
    ['창의적인', '남들과 다른 생각을 잘해요', '기존과 다른 관점으로 문제를 바라보는 창의성이 돋보임.'],
    ['상상력이 풍부한', '재미있는 상상을 많이 해요', '풍부한 상상력을 바탕으로 독특한 아이디어를 제시함.'],
    ['아이디어가 많은', '좋은 생각을 잘 떠올려요', '모둠 활동에서 참신한 아이디어를 많이 제안함.'],
    ['독창적인', '자기만의 스타일이 있어요', '자신만의 독창적인 방식으로 과제를 해결함.'],
    ['예술적 감각이 있는', '그림, 음악, 꾸미기 감각이 좋아요', '미적 감각이 뛰어나 학급 게시물과 행사 준비에 기여함.'],
    ['표현력이 좋은', '생각을 말이나 글로 잘 표현해요', '자신의 생각을 말과 글로 명확하고 풍부하게 표현함.'],
    ['발표를 잘하는', '여러 사람 앞에서도 잘 말해요', '여러 사람 앞에서도 자신의 생각을 조리 있게 발표함.'],
    ['유머 감각 있는', '친구들을 잘 웃게 해요', '재치 있는 유머로 학급 분위기를 밝고 즐겁게 만듦.'],
    ['재치 있는', '순발력 있게 말을 잘 받아쳐요', '상황에 맞는 재치 있는 말과 행동으로 주변을 즐겁게 함.'],
    ['손재주가 좋은', '만들기나 손으로 하는 일을 잘해요', '손재주가 좋아 만들기와 실습 활동에서 완성도 높은 결과물을 냄.'],
  ]],
  ['정서·마음', [
    ['밝은', '표정과 분위기가 환해요', '늘 밝은 표정과 태도로 주변에 긍정적인 에너지를 전함.'],
    ['긍정적인', '좋은 쪽으로 생각해요', '어려운 상황에서도 긍정적으로 생각하는 태도를 지님.'],
    ['차분한', '말과 행동이 안정적이에요', '언행이 차분하고 안정되어 주변에 신뢰감을 줌.'],
    ['침착한', '급한 상황에서도 당황하지 않아요', '예상치 못한 상황에서도 침착하게 대처함.'],
    ['온화한', '화를 잘 내지 않고 부드러워요', '온화한 성품으로 친구들과 원만한 관계를 유지함.'],
    ['여유로운', '쫓기지 않고 느긋해요', '여유로운 마음가짐으로 상황을 편안하게 받아들임.'],
    ['감정 표현이 솔직한', '기분을 솔직하게 말해요', '자신의 감정을 솔직하고 건강하게 표현할 줄 앎.'],
    ['감수성이 풍부한', '작은 것에도 잘 감동해요', '풍부한 감수성으로 타인과 작품에 깊이 공감함.'],
    ['회복이 빠른', '속상한 일도 금방 털고 일어나요', '실패나 어려움을 겪어도 빠르게 회복하여 다시 도전하는 힘을 지님.'],
    ['마음이 단단한', '남의 말에 쉽게 흔들리지 않아요', '주변의 평가에 쉽게 흔들리지 않는 안정된 자존감을 지님.'],
  ]],
  ['정직·바른 태도', [
    ['정직한', '거짓말을 하지 않아요', '어떤 상황에서도 정직하게 말하고 행동함.'],
    ['공정한', '누구에게나 똑같이 대해요', '편견 없이 모든 친구를 공정하게 대함.'],
    ['예의 바른', '인사와 말투가 바르고 공손해요', '교사와 친구에게 늘 예의 바르고 공손한 태도를 보임.'],
    ['겸손한', '잘해도 뽐내지 않아요', '뛰어난 성취에도 자만하지 않는 겸손한 태도를 지님.'],
    ['정의감 있는', '옳지 않은 일에 목소리를 내요', '부당한 상황에서 용기 있게 옳은 목소리를 냄.'],
    ['규칙을 잘 지키는', '학교와 학급 규칙을 잘 지켜요', '학교와 학급의 규칙을 자발적으로 준수함.'],
    ['소신 있는', '분위기에 휩쓸리지 않아요', '분위기에 휩쓸리지 않고 자신의 소신을 지킴.'],
    ['믿음직한', '믿고 맡길 수 있어요', '맡은 일을 믿고 맡길 수 있을 만큼 신뢰감을 줌.'],
    ['잘못을 인정할 줄 아는', '실수하면 바로 인정하고 고쳐요', '자신의 잘못을 솔직하게 인정하고 고쳐 나가려는 태도를 보임.'],
    ['절제력 있는', '해야 할 때와 아닐 때를 구분해요', '상황에 맞게 자신의 욕구를 조절하는 절제력을 지님.'],
  ]],
  ['협력·공동체', [
    ['협동적인', '함께하는 일에 잘 참여해요', '공동 과제에 적극 협력하여 모둠의 성과에 기여함.'],
    ['팀워크가 좋은', '친구들과 손발이 잘 맞아요', '구성원과 원활히 소통하며 조화롭게 협업함.'],
    ['양보할 줄 아는', '필요할 때 기꺼이 양보해요', '공동의 이익을 위해 기꺼이 양보할 줄 앎.'],
    ['갈등을 잘 푸는', '다툼이 생기면 잘 중재해요', '친구 사이의 갈등 상황에서 양측의 입장을 듣고 중재함.'],
    ['의견을 존중하는', '나와 다른 의견도 존중해요', '자신과 다른 의견도 존중하며 열린 자세로 토론함.'],
    ['봉사정신 있는', '남을 위해 기꺼이 시간을 써요', '학급과 이웃을 위한 봉사에 기꺼이 참여함.'],
    ['공동체를 생각하는', '우리 반 전체를 위해 행동해요', '개인보다 학급 공동체 전체를 생각하며 행동함.'],
    ['역할을 잘 나누는', '각자 잘하는 일을 잘 맡겨요', '구성원의 장점을 파악해 역할을 효율적으로 분담함.'],
    ['소통을 잘하는', '누구와도 대화가 잘 통해요', '친구들과 원활하게 소통하며 관계를 잘 형성함.'],
    ['분위기 메이커', '반 분위기를 밝게 만들어요', '특유의 밝은 에너지로 학급 분위기를 활기차게 만듦.'],
  ]],
  ['활력·도전', [
    ['활발한', '움직이고 말하는 걸 좋아해요', '활발한 성격으로 다양한 활동에 즐겁게 참여함.'],
    ['적극적인', '무엇이든 먼저 손 들고 참여해요', '수업과 학급 활동에 적극적으로 참여함.'],
    ['열정적인', '좋아하는 일에 온 힘을 쏟아요', '관심 있는 분야에 열정을 쏟으며 몰입함.'],
    ['도전적인', '어려운 일에도 해 보려고 해요', '어려운 과제에도 주저하지 않고 도전하는 자세를 지님.'],
    ['에너지가 넘치는', '지치지 않고 늘 힘이 넘쳐요', '넘치는 에너지로 주변 친구들에게 활력을 불어넣음.'],
    ['승부욕 있는', '지기 싫어서 더 열심히 해요', '건강한 승부욕을 바탕으로 목표를 향해 최선을 다함.'],
    ['행동이 빠른', '생각하면 바로 움직여요', '상황 판단이 빠르고 즉시 행동으로 옮김.'],
    ['모험심 있는', '낯선 경험도 즐겨요', '새로운 환경과 경험을 두려워하지 않고 즐김.'],
    ['운동을 좋아하는', '몸을 쓰는 활동을 즐겨요', '체육 활동에 즐겁게 참여하며 건강한 생활 습관을 지님.'],
    ['적응력이 좋은', '새 환경에도 금방 익숙해져요', '새로운 환경과 변화에 빠르게 적응함.'],
  ]],
  ['신중·내면', [
    ['신중한', '행동하기 전에 충분히 생각해요', '결정하기 전에 여러 측면을 신중하게 고려함.'],
    ['조용한', '말수는 적지만 할 일은 다 해요', '말수는 적으나 맡은 바를 묵묵히 해내는 진중함을 지님.'],
    ['사려 깊은', '말 한마디도 생각해서 해요', '상대를 생각하는 사려 깊은 말과 행동을 보임.'],
    ['섬세한', '작은 변화도 잘 알아채요', '주변의 작은 변화도 놓치지 않는 섬세함을 지님.'],
    ['관찰력이 좋은', '남들이 못 보는 걸 잘 봐요', '예리한 관찰력으로 다른 사람이 놓치는 부분을 발견함.'],
    ['독립적인', '혼자서도 척척 해내요', '스스로 판단하고 독립적으로 과제를 수행함.'],
    ['인내심 있는', '오래 기다리고 참을 줄 알아요', '어려운 상황에서도 인내하며 묵묵히 견뎌 냄.'],
    ['자기 성찰적인', '스스로를 돌아볼 줄 알아요', '자신의 행동을 돌아보고 개선점을 찾는 성찰 능력을 지님.'],
    ['진지한', '무슨 일이든 진지하게 대해요', '학습과 활동에 진지한 자세로 임함.'],
    ['자기만의 세계가 있는', '좋아하는 분야에 깊이 빠져 있어요', '자신만의 관심 분야를 깊이 있게 탐구하는 개성을 지님.'],
  ]],
];

const DEFAULT_KEYWORDS = (function () {
  const out = [];
  let id = 1;
  KW_SRC.forEach(function (g) {
    g[1].forEach(function (k) { out.push([id++, g[0], k[0], k[1], k[2]]); });
  });
  return out;
})();

/* ===================== 마니또 배정 규칙 ===================== */
// cost(a, b, past): 0이면 규칙 만족, 1이면 위반 (0~1 사이는 부분 위반). a=관찰자, b=마니또
const RULES = {
  SAME_GENDER: { label: '동성 친구끼리', group: 'gender',
    cost: function (a, b) { return a.gender && b.gender && a.gender !== b.gender ? 1 : 0; } },
  DIFF_GENDER: { label: '이성 친구끼리', group: 'gender',
    cost: function (a, b) { return a.gender && b.gender && a.gender === b.gender ? 1 : 0; } },
  NEW_PAIR: { label: '처음 만나는 친구끼리', group: 'pair',
    cost: function (a, b, past) { return past[a.num + '>' + b.num] || past[b.num + '>' + a.num] ? 1 : 0; } },
  DIFF_MONTH: { label: '생일 달이 다른 친구끼리', group: 'month',
    cost: function (a, b) { return a.month && b.month && a.month === b.month ? 1 : 0; } },
  SAME_SEASON: { label: '생일 계절이 같은 친구끼리', group: 'month',
    cost: function (a, b) { return a.month && b.month && season_(a.month) !== season_(b.month) ? 1 : 0; } },
  SAME_MBTI: { label: 'MBTI가 같은(비슷한) 친구끼리', group: 'mbti', threshold: 0.5,
    cost: function (a, b) { return a.mbti && b.mbti ? mbtiDiff_(a.mbti, b.mbti) / 4 : 0; } },
  DIFF_MBTI: { label: 'MBTI가 다른 친구끼리', group: 'mbti',
    cost: function (a, b) { return a.mbti && b.mbti ? (4 - mbtiDiff_(a.mbti, b.mbti)) / 4 : 0; } },
  DIV_MULT: { label: '번호가 약수·배수 관계인 친구끼리', group: 'number',
    cost: function (a, b) { return a.num % b.num === 0 || b.num % a.num === 0 ? 0 : 1; } },
  COPRIME: { label: '번호가 서로소인 친구끼리', group: 'number',
    cost: function (a, b) { return gcd_(a.num, b.num) === 1 ? 0 : 1; } },
};

// 비용은 모두 정수 (부동소수 오차 없이 최적해를 찾기 위해)
const RULE_WEIGHT = 1000000;  // 규칙 위반 1건. 예전 짝 비용을 아무리 더해도 넘지 못하도록 크게
const REPEAT_SAME = 60;       // 예전에 같은 방향으로 관찰한 적 있음 (회당)
const REPEAT_REV = 15;        // 예전에 반대 방향으로 관찰한 적 있음 (회당)
const NOISE = 10;             // 무작위성 (0~9)

function season_(m) { m = Number(m); return m === 12 || m <= 2 ? '겨울' : m <= 5 ? '봄' : m <= 8 ? '여름' : '가을'; }
function mbtiDiff_(x, y) { let d = 0; for (let i = 0; i < 4; i++) if (x.charAt(i) !== y.charAt(i)) d++; return d; }
function gcd_(a, b) { while (b) { const t = a % b; a = b; b = t; } return a; }

/**
 * 최소비용 유량으로 배정: 모든 학생이 정확히 k명을 관찰하고 정확히 k명에게 관찰받음.
 * opts.noise=false 이면 무작위성 없이 규칙 위반 최소 개수만 구함 (규칙분석용)
 */
function makeAssignment_(people, k, ruleKeys, past, opts) {
  opts = opts || {};
  const useNoise = opts.noise !== false;
  const n = people.length;
  if (n < k + 1) throw new Error('학생 수가 너무 적습니다. 최소 ' + (k + 1) + '명이 필요합니다.');
  const cost = function (a, b) {
    let c = useNoise ? Math.floor(Math.random() * NOISE) : 0;
    ruleKeys.forEach(function (key) { c += Math.round(RULE_WEIGHT * RULES[key].cost(a, b, past)); });
    c += REPEAT_SAME * (past[a.num + '>' + b.num] || 0) + REPEAT_REV * (past[b.num + '>' + a.num] || 0);
    return c;
  };
  const S = 0, T = 2 * n + 1, N = 2 * n + 2;
  const g = [];
  for (let i = 0; i < N; i++) g.push([]);
  const add = function (u, v, cap, c) {
    g[u].push({ v: v, cap: cap, cost: c, rev: g[v].length });
    g[v].push({ v: u, cap: 0, cost: -c, rev: g[u].length - 1 });
  };
  for (let i = 0; i < n; i++) { add(S, 1 + i, k, 0); add(n + 1 + i, T, k, 0); }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j) add(1 + i, n + 1 + j, 1, cost(people[i], people[j]));

  for (let flow = 0; flow < n * k; flow++) {
    const dist = new Array(N).fill(Infinity), inQ = new Array(N).fill(false);
    const pv = new Array(N).fill(-1), pe = new Array(N).fill(-1);
    dist[S] = 0;
    const q = [S]; inQ[S] = true;
    let head = 0;
    while (head < q.length) {
      const u = q[head++]; inQ[u] = false;
      for (let x = 0; x < g[u].length; x++) {
        const e = g[u][x];
        if (e.cap > 0 && dist[u] + e.cost < dist[e.v]) {
          dist[e.v] = dist[u] + e.cost; pv[e.v] = u; pe[e.v] = x;
          if (!inQ[e.v]) { q.push(e.v); inQ[e.v] = true; }
        }
      }
    }
    if (dist[T] === Infinity) throw new Error('배정에 실패했습니다.');
    for (let v = T; v !== S; v = pv[v]) {
      const e = g[pv[v]][pe[v]];
      e.cap -= 1; g[v][e.rev].cap += 1;
    }
  }

  const pairs = [];
  for (let i = 0; i < n; i++) {
    g[1 + i].forEach(function (e) {
      if (e.v > n && e.v <= 2 * n && e.cap === 0) pairs.push({ o: people[i].num, t: people[e.v - n - 1].num });
    });
  }
  const byNum = {};
  people.forEach(function (p) { byNum[p.num] = p; });
  const violations = {};
  ruleKeys.forEach(function (key) {
    const th = RULES[key].threshold || 1;
    violations[key] = pairs.filter(function (p) { return RULES[key].cost(byNum[p.o], byNum[p.t], past) >= th; }).length;
  });
  const repeats = pairs.filter(function (p) { return past[p.o + '>' + p.t]; }).length;
  return { pairs: pairs, violations: violations, repeats: repeats };
}

/* ===================== 일치도·점수 계산 ===================== */
/**
 * 두 키워드 묶음의 일치도(%). 같은 키워드 1점, 다르지만 같은 영역이면 partial점.
 * 일치도 = 2 × 점수 / (A개수 + B개수) × 100   (다이스 계수 방식)
 */
function similarity_(a, b, catOf, partial) {
  if (!a || !b || !a.length || !b.length) return null;
  const setA = {}, setB = {};
  a.forEach(function (id) { setA[id] = true; });
  b.forEach(function (id) { setB[id] = true; });
  let exact = 0;
  const remA = {}, remB = {};
  a.forEach(function (id) { if (setB[id]) exact++; else remA[catOf[id]] = (remA[catOf[id]] || 0) + 1; });
  b.forEach(function (id) { if (!setA[id]) remB[catOf[id]] = (remB[catOf[id]] || 0) + 1; });
  let cat = 0;
  Object.keys(remA).forEach(function (c) { cat += Math.min(remA[c], remB[c] || 0); });
  return round1_((exact + partial * cat) * 2 / (a.length + b.length) * 100);
}

function jaccard_(a, b) {
  if (!a.length || !b.length) return 0;
  const inter = a.filter(function (x) { return b.indexOf(x) >= 0; }).length;
  return inter / (a.length + b.length - inter);
}

/**
 * 회차 점수 계산.
 * 知己 = 내 자기묘사 vs 나를 관찰한 마니또들의 묘사 (평균)
 * 知彼 = 내가 쓴 마니또 묘사 vs 그 마니또의 자기묘사 (평균)
 * 지피지기 지수 = 知己와 知彼의 평균. 3편을 모두 낸 학생만 순위에 오름.
 * 최종 점수 = 지피지기 지수 + 맞힌 수 × 맞히기 보너스 + 안 들킨 수 × 은신 보너스
 * guesses: { 추측자번호: [추측한 번호들] }
 */
function scoreRound_(assigns, resp, guesses, catOf, partial, bonusGuess, bonusHide) {
  guesses = guesses || {};
  const people = [];
  assigns.forEach(function (a) { if (people.indexOf(a.o) < 0) people.push(a.o); });
  const avg = function (arr) {
    const v = arr.filter(function (x) { return x !== null; });
    return v.length ? round1_(v.reduce(function (s, x) { return s + x; }, 0) / v.length) : null;
  };
  const rows = people.map(function (p) {
    const self = resp[p + '>' + p];
    const observers = assigns.filter(function (a) { return a.t === p; }).map(function (a) { return a.o; });
    const targets = assigns.filter(function (a) { return a.o === p; }).map(function (a) { return a.t; });
    const jigi = avg(self ? observers.filter(function (o) { return resp[o + '>' + p]; })
      .map(function (o) { return similarity_(self, resp[o + '>' + p], catOf, partial); }) : []);
    const jipi = avg(targets.filter(function (t) { return resp[p + '>' + t] && resp[t + '>' + t]; })
      .map(function (t) { return similarity_(resp[p + '>' + t], resp[t + '>' + t], catOf, partial); }));
    const peerDone = targets.filter(function (t) { return resp[p + '>' + t]; }).length;
    const complete = !!self && peerDone === targets.length;
    const myGuess = guesses[p] || [];
    const caught = myGuess.filter(function (g) { return observers.indexOf(g) >= 0; }).length;
    const hidden = targets.filter(function (t) { return guesses[t] && guesses[t].length && guesses[t].indexOf(p) < 0; }).length;
    const index = complete ? avg([jigi, jipi]) : null;
    const bonus = caught * (bonusGuess || 0) + hidden * (bonusHide || 0);
    return {
      num: p, jigi: jigi, jipi: jipi, index: index, caught: caught, hidden: hidden, bonus: bonus,
      final: index === null ? null : round1_(index + bonus), rank: null,
      selfDone: !!self, peerDone: peerDone, guessed: myGuess.length > 0,
      received: observers.filter(function (o) { return resp[o + '>' + p]; }).length
    };
  });
  rankRows_(rows, 'final');
  return rows;
}

function rankRows_(rows, key) {
  key = key || 'final';
  const ranked = rows.filter(function (r) { return r[key] !== null && r[key] !== undefined; })
    .sort(function (a, b) { return b[key] - a[key]; });
  ranked.forEach(function (r, i) {
    r.rank = i > 0 && r[key] === ranked[i - 1][key] ? ranked[i - 1].rank : i + 1;
  });
  return ranked;
}

/** 키워드 빈도 → 상위 n개 id */
function topIds_(counts, n) {
  return Object.keys(counts).map(Number).sort(function (a, b) { return counts[b] - counts[a] || a - b; }).slice(0, n);
}

/** 화면 순서대로 연속 선택했는지 판단 (positions: 선택한 순서대로의 화면 위치) */
function isSequential_(positions) {
  if (!positions || positions.length < 5) return false;
  for (let i = 1; i < positions.length; i++) if (positions[i] <= positions[i - 1]) return false;
  return positions[positions.length - 1] < positions.length + 3;
}

function round1_(x) { return Math.round(x * 10) / 10; }

/* ===================== 시트 공통 ===================== */
function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }

function sheet_(name) {
  const sh = ss_().getSheetByName(name);
  if (!sh) throw new Error("'" + name + "' 시트가 없습니다. [마니또 관리] > ① 초기 설정을 먼저 실행하세요.");
  return sh;
}

function headOf_(sh) {
  const lc = sh.getLastColumn();
  return lc ? sh.getRange(1, 1, 1, lc).getValues()[0].map(function (h) { return String(h).trim(); }) : [];
}

function rows_(name) {
  const values = sheet_(name).getDataRange().getValues();
  if (values.length < 2) return [];
  const head = values[0].map(function (h) { return String(h).trim(); });
  return values.slice(1).map(function (r, i) {
    const o = { _row: i + 2 };
    head.forEach(function (h, j) { if (h) o[h] = r[j]; });
    return o;
  });
}

/** 머리글 이름 기준으로 한 행 쓰기. rowIdx가 없으면 맨 아래에 추가. text=true면 행 전체를 텍스트 서식으로 */
function writeObj_(name, rowIdx, obj, text) {
  const sh = sheet_(name);
  const head = headOf_(sh);
  let row;
  if (rowIdx) row = sh.getRange(rowIdx, 1, 1, head.length).getValues()[0];
  else { row = head.map(function () { return ''; }); rowIdx = sh.getLastRow() + 1; }
  Object.keys(obj).forEach(function (k) { const j = head.indexOf(k); if (j >= 0) row[j] = obj[k]; });
  const rg = sh.getRange(rowIdx, 1, 1, head.length);
  if (text) { rg.setNumberFormat('@'); row = row.map(function (v) { return v === null || v === undefined ? '' : String(v); }); }
  rg.setValues([row]);
  return rowIdx;
}

function setCell_(name, rowIdx, col, value) {
  const sh = sheet_(name);
  const j = headOf_(sh).indexOf(col);
  if (j < 0) throw new Error("'" + name + "' 시트에 '" + col + "' 열이 없습니다.");
  sh.getRange(rowIdx, j + 1).setValue(value);
}

/** 시트 전체를 머리글 + 데이터로 다시 씀 */
function rewriteSheet_(name, head, data) {
  const ss = ss_();
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  sh.clearContents();
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#E7ECF7');
  sh.setFrozenRows(1);
  if (data.length) sh.getRange(2, 1, data.length, head.length).setValues(data);
  return sh;
}

function isTrue_(v, dflt) {
  if (v === '' || v === null || v === undefined) return dflt;
  return v === true || String(v).trim().toUpperCase() === 'TRUE';
}

function config_() {
  const cfg = {};
  DEFAULT_CONFIG.forEach(function (r) { cfg[r[0]] = r[1]; });
  try {
    rows_(SH.CONFIG).forEach(function (r) { if (String(r['항목']).trim()) cfg[String(r['항목']).trim()] = r['값']; });
  } catch (e) { /* 설정 시트가 없으면 기본값 */ }
  return cfg;
}

function num_(v, dflt) { const n = Number(v); return v === '' || v === null || isNaN(n) ? dflt : n; }

function normGender_(v) {
  const s = String(v || '').trim();
  if (/^(남|m|male|1)/i.test(s)) return '남';
  if (/^(여|f|female|2)/i.test(s)) return '여';
  return '';
}

function normMbti_(v) {
  const s = String(v || '').trim().toUpperCase();
  return /^[EI][SN][TF][JP]$/.test(s) ? s : '';
}

function students_() {
  return rows_(SH.STUDENTS).filter(function (r) {
    return String(r['이름']).trim() && Number(r['번호']) > 0 && isTrue_(r['활성'], true);
  }).map(function (r) {
    const m = parseInt(r['생일(월)'], 10);
    return {
      num: Number(r['번호']), name: String(r['이름']).trim(), pin: String(r['PIN']).trim(),
      gender: normGender_(r['성별']), month: m >= 1 && m <= 12 ? m : 0, mbti: normMbti_(r['MBTI']), _row: r._row
    };
  });
}

function nameMap_() {
  const m = {};
  rows_(SH.STUDENTS).forEach(function (r) { if (r['번호'] !== '') m[Number(r['번호'])] = String(r['이름']).trim(); });
  return m;
}

function keywords_() {
  return rows_(SH.KEYWORDS).filter(function (r) { return r['ID'] !== '' && r['키워드'] !== ''; }).map(function (r) {
    return { id: Number(r['ID']), cat: String(r['영역']), name: String(r['키워드']), desc: String(r['학생용 설명']), sentence: String(r['행특 표현 예시']) };
  });
}

function kwIndex_(kws) {
  const byId = {}, catOf = {}, cats = [];
  kws.forEach(function (k) { byId[k.id] = k; catOf[k.id] = k.cat; if (cats.indexOf(k.cat) < 0) cats.push(k.cat); });
  return { byId: byId, catOf: catOf, cats: cats, name: function (id) { return byId[id] ? byId[id].name : '(삭제된 키워드)'; } };
}

function rounds_() {
  return rows_(SH.ROUNDS).filter(function (r) { return r['회차'] !== ''; }).map(function (r) {
    return {
      no: Number(r['회차']), start: r['시작일'], writeStart: r['작성 시작일'], end: r['마감일'],
      status: String(r['상태']).trim(), mission: String(r['미션'] || ''), rules: String(r['배정 규칙'] || ''), _row: r._row
    };
  });
}

function currentRound_() { const rs = rounds_(); return rs.length ? rs[rs.length - 1] : null; }
function openRoundNos_() { return rounds_().filter(function (r) { return r.status === STATUS.OPEN; }).map(function (r) { return r.no; }); }
function setRoundStatus_(round, status) { setCell_(SH.ROUNDS, round._row, '상태', status); }

function assigns_(roundNo) {
  return rows_(SH.ASSIGN).filter(function (r) { return Number(r['회차']) === roundNo; })
    .map(function (r) { return { o: Number(r['관찰자번호']), t: Number(r['마니또번호']), seen: r['확인시각'] !== '', _row: r._row }; });
}

function parseIds_(s) {
  return String(s === null || s === undefined ? '' : s).split(/[^0-9]+/).filter(function (x) { return x; }).map(Number);
}

/** 응답 전체 (제외 표시 포함) */
function respAll_() {
  return rows_(SH.RESP).filter(function (r) { return r['회차'] !== ''; }).map(function (r) {
    return {
      round: Number(r['회차']), writer: Number(r['작성자번호']), target: Number(r['대상번호']), ids: parseIds_(r['키워드ID']),
      note: String(r['관찰 일화'] || '').trim(), flags: String(r['확인 필요'] || '').trim(), excluded: isTrue_(r['제외'], false),
      sec: num_(r['작성시간(초)'], 0), _row: r._row
    };
  });
}

/** 점수 계산용 응답 맵 { '작성자>대상': [ids] } (제외 표시된 응답은 뺌) */
function respMap_(roundNo, all) {
  const m = {};
  (all || respAll_()).forEach(function (r) {
    if (r.round === roundNo && !r.excluded && r.ids.length) m[r.writer + '>' + r.target] = r.ids;
  });
  return m;
}

function guessAll_() {
  return rows_(SH.GUESS).filter(function (r) { return r['회차'] !== ''; }).map(function (r) {
    return { round: Number(r['회차']), guesser: Number(r['추측자번호']), nums: parseIds_(r['추측번호']), _row: r._row };
  });
}

function guessMap_(roundNo, all) {
  const m = {};
  (all || guessAll_()).forEach(function (g) { if (g.round === roundNo && g.nums.length) m[g.guesser] = g.nums; });
  return m;
}

function notesAll_() {
  return rows_(SH.NOTES).filter(function (r) { return r['회차'] !== ''; }).map(function (r) {
    return {
      at: String(r['시각']), round: Number(r['회차']), from: Number(r['보낸이번호']), to: Number(r['받는이번호']),
      text: String(r['내용'] || ''), visible: isTrue_(r['공개'], true), _row: r._row
    };
  });
}

function tobsAll_() {
  return rows_(SH.TOBS).filter(function (r) { return r['번호'] !== ''; }).map(function (r) {
    return { date: r['날짜'] instanceof Date ? fmtDate_(r['날짜']) : String(r['날짜']), num: Number(r['번호']), ids: parseIds_(r['키워드ID']), memo: String(r['메모'] || '').trim(), _row: r._row };
  });
}

function pastPairs_(exceptRound) {
  const past = {};
  rows_(SH.ASSIGN).forEach(function (r) {
    if (Number(r['회차']) === exceptRound) return;
    const key = Number(r['관찰자번호']) + '>' + Number(r['마니또번호']);
    past[key] = (past[key] || 0) + 1;
  });
  return past;
}

function results_() {
  const nz = function (v) { return v === '' || v === null || v === undefined ? null : Number(v); };
  return rows_(SH.RESULT).filter(function (r) { return r['회차'] !== ''; }).map(function (r) {
    return {
      round: Number(r['회차']), num: Number(r['번호']), jigi: nz(r['知己(%)']), jipi: nz(r['知彼(%)']), index: nz(r['지피지기 지수']),
      caught: nz(r['맞힌 수']) || 0, hidden: nz(r['안 들킨 수']) || 0, bonus: nz(r['보너스']) || 0,
      final: nz(r['최종 점수']) === null ? nz(r['지피지기 지수']) : nz(r['최종 점수']), rank: nz(r['순위'])
    };
  });
}

function fmtDate_(d) {
  if (!(d instanceof Date)) return String(d || '');
  const u = Number(Utilities.formatDate(d, TZ, 'u'));
  return Utilities.formatDate(d, TZ, 'M/d') + '(' + '월화수목금토일'.charAt(u - 1) + ')';
}

function ymd_(d) { return Utilities.formatDate(d, TZ, 'yyyyMMdd'); }
function now_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'); }
function addDays_(d, n) { const x = new Date(d.getTime()); x.setDate(x.getDate() + Number(n)); return x; }

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function ui_() { return SpreadsheetApp.getUi(); }

/* ===================== 교사 메뉴 ===================== */
function onOpen() {
  const ui = ui_();
  ui.createMenu('마니또 관리')
    .addItem('① 초기 설정 (시트 만들기·업데이트)', 'setupSheets')
    .addItem('② PIN 일괄 발급 (나눠 줄 때만)', 'issuePins')
    .addSeparator()
    .addItem('③ 새 회차 시작 (배정 규칙 선택)', 'startNewRound')
    .addItem('④ 관찰 기록 작성 열기', 'openWriting')
    .addItem('⑤ 마감 및 결과 공개', 'closeRound')
    .addSeparator()
    .addItem('미제출자 확인', 'showMissing')
    .addItem('확인 필요 제출 보기', 'showFlags')
    .addItem('결과 전체 다시 계산', 'recomputeMenu')
    .addSubMenu(ui.createMenu('연말 자료')
      .addItem('누적 리포트 만들기', 'buildReport')
      .addItem('성격 카드 문서 만들기 (인쇄용)', 'makeCardsDoc')
      .addItem('AI 행특 초안 만들기', 'aiDrafts')
      .addItem('AI API 키 설정', 'setApiKey'))
    .addSubMenu(ui.createMenu('도구')
      .addItem('규칙 분석 시트 만들기 (수학 탐구)', 'buildMathSheet')
      .addItem('자동 진행 트리거 설치', 'installTrigger'))
    .addToUi();
}

function setupSheets() {
  const ss = ss_();
  const added = [];
  Object.keys(HEAD).forEach(function (name) {
    let sh = ss.getSheetByName(name);
    if (!sh) { sh = ss.insertSheet(name); added.push(name + ' 탭'); }
    if (sh.getLastRow() === 0) sh.getRange(1, 1, 1, HEAD[name].length).setValues([HEAD[name]]);
    else {
      const have = headOf_(sh);
      const miss = HEAD[name].filter(function (h) { return have.indexOf(h) < 0; });
      if (miss.length) {
        sh.getRange(1, have.length + 1, 1, miss.length).setValues([miss]);
        added.push(name + ' 탭에 ' + miss.join(', ') + ' 열');
      }
    }
    sh.getRange(1, 1, 1, sh.getLastColumn()).setFontWeight('bold').setBackground('#E7ECF7');
    sh.setFrozenRows(1);
  });
  const cfg = ss.getSheetByName(SH.CONFIG);
  const have = cfg.getLastRow() > 1 ? cfg.getRange(2, 1, cfg.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]).trim(); }) : [];
  const missing = DEFAULT_CONFIG.filter(function (r) { return have.indexOf(r[0]) < 0; });
  if (missing.length) {
    cfg.getRange(cfg.getLastRow() + 1, 1, missing.length, 3).setValues(missing);
    added.push('설정 항목 ' + missing.length + '개');
  }
  const kw = ss.getSheetByName(SH.KEYWORDS);
  if (kw.getLastRow() < 2) kw.getRange(2, 1, DEFAULT_KEYWORDS.length, 5).setValues(DEFAULT_KEYWORDS);
  ss.getSheetByName(SH.STUDENTS).getRange('C:C').setNumberFormat('@');
  if (openRoundNos_().length) { recomputeAll_(); added.push('결과 탭 새 형식으로 다시 계산'); }
  ui_().alert('초기 설정 완료 (v' + VERSION + ')',
    (added.length ? '추가된 항목: ' + added.join(' / ') + '\n\n' : '') +
    '학생명단에 번호, 이름, 성별, 생일(월)을 입력하세요. 학생은 첫 접속 때 PIN을 직접 만듭니다.\n' +
    '(PIN을 직접 나눠 주고 싶으면 ② PIN 일괄 발급)\n' +
    '설정 탭의 교사 PIN을 정하면 웹앱에서 번호 0으로 담임 화면에 들어갈 수 있습니다.',
    ui_().ButtonSet.OK);
}

function issuePins() {
  const sh = sheet_(SH.STUDENTS);
  const head = headOf_(sh);
  const cN = head.indexOf('이름'), cP = head.indexOf('PIN');
  const data = sh.getDataRange().getValues();
  const used = {};
  data.slice(1).forEach(function (r) { if (String(r[cP]).trim()) used[String(r[cP]).trim()] = true; });
  let n = 0;
  for (let i = 1; i < data.length; i++) {
    if (!String(data[i][cN]).trim() || String(data[i][cP]).trim()) continue;
    let pin;
    do { pin = String(1000 + Math.floor(Math.random() * 9000)); } while (used[pin]);
    used[pin] = true;
    sh.getRange(i + 1, cP + 1).setNumberFormat('@').setValue(pin);
    n++;
  }
  ui_().alert('PIN 발급', n + '명에게 새 PIN을 발급했습니다. (이미 PIN이 있는 학생은 그대로 둡니다)', ui_().ButtonSet.OK);
}

function startNewRound() {
  const rules = Object.keys(RULES).map(function (k) { return { key: k, label: RULES[k].label, group: RULES[k].group }; });
  const html = HtmlService.createHtmlOutput(newRoundDialogHtml_(rules)).setWidth(460).setHeight(640);
  ui_().showModalDialog(html, '새 회차 시작');
}

function newRoundDialogHtml_(rules) {
  const groupName = { gender: '성별', pair: '만남', month: '생일', mbti: 'MBTI', number: '번호(수학)' };
  let items = '';
  rules.forEach(function (r) {
    items += '<label class="r"><input type="checkbox" value="' + r.key + '" data-g="' + r.group + '"> <span class="g">' +
      groupName[r.group] + '</span>' + r.label + '</label>';
  });
  return '<style>body{font-family:-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;font-size:14px;color:#222}' +
    '.r{display:block;padding:7px 4px;border-bottom:1px solid #eee;cursor:pointer}.g{display:inline-block;min-width:66px;font-size:12px;color:#3B5BDB}' +
    'input[type=text]{width:100%;padding:8px;box-sizing:border-box;margin-top:4px}button{padding:9px 14px;margin-top:12px;border:0;border-radius:8px;cursor:pointer}' +
    '.p{background:#3B5BDB;color:#fff}.s{background:#eef}#out{white-space:pre-wrap;margin-top:12px;background:#f6f7fb;padding:10px;border-radius:8px;display:none}' +
    '.hint{color:#666;font-size:12px;margin:4px 0 8px}</style>' +
    '<b>배정 규칙</b><div class="hint">아무것도 고르지 않으면 무작위(예전 짝은 되도록 피함). 같은 분류는 하나만 고를 수 있어요.</div>' +
    items +
    '<button class="s" onclick="randomRule()">규칙 랜덤 뽑기</button>' +
    '<div style="margin-top:14px"><b>이번 회차 미션 (선택)</b><input type="text" id="mission" placeholder="예: 마니또에게 칭찬 쪽지 1장 보내기"></div>' +
    '<button class="p" id="go" onclick="go()">배정하고 회차 시작</button><div id="out"></div>' +
    '<script>' +
    'var boxes=[].slice.call(document.querySelectorAll("input[type=checkbox]"));' +
    'boxes.forEach(function(b){b.onchange=function(){if(b.checked)boxes.forEach(function(x){if(x!==b&&x.dataset.g===b.dataset.g)x.checked=false;});};});' +
    'function randomRule(){boxes.forEach(function(x){x.checked=false;});var b=boxes[Math.floor(Math.random()*boxes.length)];b.checked=true;}' +
    'function go(){var rules=boxes.filter(function(b){return b.checked;}).map(function(b){return b.value;});' +
    'document.getElementById("go").disabled=true;document.getElementById("go").textContent="배정 중...";' +
    'google.script.run.withSuccessHandler(function(msg){var o=document.getElementById("out");o.style.display="block";o.textContent=msg;document.getElementById("go").textContent="완료";})' +
    '.withFailureHandler(function(e){alert(e.message);document.getElementById("go").disabled=false;document.getElementById("go").textContent="배정하고 회차 시작";})' +
    '.createRound(rules,document.getElementById("mission").value);}' +
    '</script>';
}

/** 다이얼로그에서 호출: 배정 실행 후 결과 요약 문자열 반환 */
function createRound(ruleKeys, mission) {
  ruleKeys = (ruleKeys || []).filter(function (k) { return RULES[k]; });
  const groups = {};
  ruleKeys.forEach(function (k) {
    if (groups[RULES[k].group]) throw new Error('같은 분류의 규칙은 하나만 고를 수 있습니다.');
    groups[RULES[k].group] = true;
  });
  return withLock_(function () {
    const cfg = config_();
    const k = num_(cfg['마니또 수'], 2);
    const studs = students_();
    const rounds = rounds_();
    const last = rounds.length ? rounds[rounds.length - 1] : null;
    const roundNo = last ? Math.max.apply(null, rounds.map(function (r) { return r.no; })) + 1 : 1;
    const res = makeAssignment_(studs, k, ruleKeys, pastPairs_(-1));
    const nameOf = {};
    studs.forEach(function (s) { nameOf[s.num] = s.name; });

    const today = new Date();
    const writeStart = addDays_(today, num_(cfg['관찰 기간(일)'], 7));
    const end = addDays_(writeStart, num_(cfg['작성 기간(일)'], 3));
    const ruleText = ruleKeys.map(function (k2) { return RULES[k2].label; }).join(', ') || '무작위';
    const exceptions = ruleKeys.reduce(function (s, k2) { return s + res.violations[k2]; }, 0);
    const unclosed = last && last.status !== STATUS.OPEN && last.status !== STATUS.STOP;
    if (unclosed) setRoundStatus_(last, STATUS.STOP);
    writeObj_(SH.ROUNDS, null, { '회차': roundNo, '시작일': today, '작성 시작일': writeStart, '마감일': end, '상태': STATUS.OBSERVE,
      '미션': mission || '', '배정 규칙': ruleText, '규칙 예외(건)': exceptions });

    const sh = sheet_(SH.ASSIGN);
    const head = headOf_(sh);
    const rows = res.pairs.sort(function (a, b) { return a.o - b.o || a.t - b.t; }).map(function (p) {
      const o = { '회차': roundNo, '관찰자번호': p.o, '관찰자': nameOf[p.o], '마니또번호': p.t, '마니또': nameOf[p.t], '확인시각': '' };
      return head.map(function (h) { return o[h] === undefined ? '' : o[h]; });
    });
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, head.length).setValues(rows);

    let msg = roundNo + '회차를 시작했습니다.\n학생 ' + studs.length + '명, 1인당 마니또 ' + k + '명\n규칙: ' + ruleText + '\n';
    ruleKeys.forEach(function (k2) {
      msg += '  - ' + RULES[k2].label + ': ' + (res.violations[k2] ? '예외 ' + res.violations[k2] + '건 (조건을 모두 만족하는 배정이 불가능)' : '모두 만족') + '\n';
    });
    msg += '예전에 같은 방향으로 만난 적 있는 짝: ' + res.repeats + '건\n';
    msg += '작성 시작: ' + fmtDate_(writeStart) + ', 마감: ' + fmtDate_(end);
    if (unclosed) msg += '\n\n주의: ' + last.no + '회차를 마감하지 않은 채 새 회차를 시작해 중단 처리했습니다.';
    return msg;
  });
}

function openWriting() {
  const r = currentRound_();
  if (!r) return ui_().alert('진행 중인 회차가 없습니다.');
  setRoundStatus_(r, STATUS.WRITE);
  ui_().alert(r.no + '회차 작성을 열었습니다. 학생들이 웹앱에서 관찰 기록을 쓸 수 있습니다.');
}

function closeRound() {
  const ui = ui_();
  const r = currentRound_();
  if (!r) return ui.alert('진행 중인 회차가 없습니다.');
  const missing = missingText_(r.no);
  if (missing) {
    const ans = ui.alert('미제출자가 있습니다', missing + '\n\n그래도 마감할까요?', ui.ButtonSet.YES_NO);
    if (ans !== ui.Button.YES) return;
  }
  setRoundStatus_(r, STATUS.OPEN);
  const rows = recomputeAll_().filter(function (x) { return x.round === r.no; });
  const ranked = rows.filter(function (x) { return x.rank; }).length;
  ui.alert(r.no + '회차 결과를 공개했습니다.', '순위에 오른 학생 ' + ranked + '명 / 전체 ' + rows.length + '명', ui.ButtonSet.OK);
}

function recomputeMenu() {
  const rows = recomputeAll_();
  ui_().alert('결과를 다시 계산했습니다.', '공개된 회차 ' + openRoundNos_().length + '개, ' + rows.length + '행', ui_().ButtonSet.OK);
}

/** 공개된 모든 회차의 결과를 응답·추측 원본에서 다시 계산해 결과 탭을 통째로 씀 */
function recomputeAll_() {
  const cfg = config_();
  const kx = kwIndex_(keywords_());
  const nameOf = nameMap_();
  const resp = respAll_(), guesses = guessAll_();
  const partial = num_(cfg['영역 일치 점수'], 0.5), bg = num_(cfg['맞히기 보너스'], 0), bh = num_(cfg['은신 보너스'], 0);
  const out = [];
  openRoundNos_().forEach(function (no) {
    scoreRound_(assigns_(no), respMap_(no, resp), guessMap_(no, guesses), kx.catOf, partial, bg, bh)
      .sort(function (a, b) { return a.num - b.num; })
      .forEach(function (r) { r.round = no; out.push(r); });
  });
  const nz = function (v) { return v === null || v === undefined ? '' : v; };
  withLock_(function () {
    rewriteSheet_(SH.RESULT, HEAD[SH.RESULT], out.map(function (r) {
      return [r.round, r.num, nameOf[r.num] || '', nz(r.jigi), nz(r.jipi), nz(r.index), r.caught, r.hidden, r.bonus, nz(r.final), nz(r.rank),
        r.selfDone ? 'O' : 'X', r.peerDone, r.received];
    }));
  });
  return out;
}

function missingText_(roundNo) {
  const nameOf = nameMap_();
  const resp = respMap_(roundNo);
  const assigns = assigns_(roundNo);
  const people = [];
  assigns.forEach(function (a) { if (people.indexOf(a.o) < 0) people.push(a.o); });
  const lines = [];
  people.sort(function (a, b) { return a - b; }).forEach(function (p) {
    const miss = [];
    if (!resp[p + '>' + p]) miss.push('자기 묘사');
    assigns.filter(function (a) { return a.o === p && !resp[p + '>' + a.t]; })
      .forEach(function (a) { miss.push(nameOf[a.t] + ' 묘사'); });
    if (miss.length) lines.push(p + '번 ' + nameOf[p] + ': ' + miss.join(', '));
  });
  return lines.join('\n');
}

function showMissing() {
  const r = currentRound_();
  if (!r) return ui_().alert('회차가 없습니다.');
  ui_().alert(r.no + '회차 미제출 현황', missingText_(r.no) || '모두 제출했습니다.', ui_().ButtonSet.OK);
}

function showFlags() {
  const nameOf = nameMap_();
  const lines = respAll_().filter(function (r) { return r.flags; }).map(function (r) {
    return r.round + '회 ' + r.writer + '번 ' + nameOf[r.writer] + ' → ' + (r.writer === r.target ? '자기' : nameOf[r.target]) + ': ' + r.flags +
      (r.excluded ? ' [점수 제외됨]' : '') + ' (응답 탭 ' + r._row + '행)';
  });
  ui_().alert('확인 필요 제출 ' + lines.length + '건',
    (lines.join('\n') || '없습니다.') + '\n\n점수에서 빼려면 응답 탭의 제외 열을 TRUE로 바꾸거나 담임 화면에서 제외를 누른 뒤 결과를 다시 계산하세요.',
    ui_().ButtonSet.OK);
}

function installTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'autoAdvance') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('autoAdvance').timeBased().everyDays(1).atHour(7).inTimezone(TZ).create();
  ui_().alert('매일 아침 7시에 자동 진행을 확인합니다. 설정 탭의 자동 진행 값을 TRUE로 바꿔야 실제로 동작합니다.');
}

/** 시간 트리거: 작성 시작일이 되면 작성 열기, 마감일이 지나면 결과 공개 */
function autoAdvance() {
  if (!isTrue_(config_()['자동 진행'], false)) return;
  const r = currentRound_();
  if (!r) return;
  const today = ymd_(new Date());
  if (r.status === STATUS.OBSERVE && r.writeStart instanceof Date && today >= ymd_(r.writeStart)) setRoundStatus_(r, STATUS.WRITE);
  else if (r.status === STATUS.WRITE && r.end instanceof Date && today > ymd_(r.end)) { setRoundStatus_(r, STATUS.OPEN); recomputeAll_(); }
}

/* ===================== 누적 집계 (리포트·카드·담임 화면 공용) ===================== */
function aggregate_() {
  const kx = kwIndex_(keywords_());
  const nameOf = nameMap_();
  const open = openRoundNos_();
  const respRaw = respAll_();
  const resp = respRaw.filter(function (r) { return !r.excluded && open.indexOf(r.round) >= 0; });
  const res = results_().filter(function (r) { return open.indexOf(r.round) >= 0; });
  const notes = notesAll_().filter(function (n) { return n.visible && open.indexOf(n.round) >= 0; });
  const tobs = tobsAll_();
  const flagged = respRaw.filter(function (r) { return r.flags; });
  return { kx: kx, nameOf: nameOf, open: open, resp: resp, res: res, notes: notes, tobs: tobs, flagged: flagged };
}

function studentAgg_(A, num) {
  const peer = {}, self = {}, teacher = {}, cats = {};
  const episodes = [];
  A.resp.forEach(function (r) {
    if (r.target !== num) return;
    if (r.writer === num) r.ids.forEach(function (id) { self[id] = (self[id] || 0) + 1; });
    else r.ids.forEach(function (id) { peer[id] = (peer[id] || 0) + 1; const c = A.kx.catOf[id]; if (c) cats[c] = (cats[c] || 0) + 1; });
    if (r.note) episodes.push({ round: r.round, writer: r.writer, who: r.writer === num ? '본인' : (A.nameOf[r.writer] || r.writer), text: r.note });
  });
  const obs = A.tobs.filter(function (o) { return o.num === num; });
  obs.forEach(function (o) { o.ids.forEach(function (id) { teacher[id] = (teacher[id] || 0) + 1; }); });
  const mine = A.res.filter(function (r) { return r.num === num; }).sort(function (a, b) { return a.round - b.round; });
  const scored = mine.filter(function (r) { return r.index !== null; });
  const avg = function (arr) { return arr.length ? round1_(arr.reduce(function (s, x) { return s + x; }, 0) / arr.length) : null; };
  const peerTop = topIds_(peer, 10), selfTop = topIds_(self, 10), teacherTop = topIds_(teacher, 10);
  const partial = 0.5;
  return {
    peer: peer, self: self, teacher: teacher, cats: cats, episodes: episodes, obs: obs, results: mine,
    rounds: scored.length,
    avgIndex: avg(scored.map(function (r) { return r.index; })),
    avgJigi: avg(mine.filter(function (r) { return r.jigi !== null; }).map(function (r) { return r.jigi; })),
    avgJipi: avg(mine.filter(function (r) { return r.jipi !== null; }).map(function (r) { return r.jipi; })),
    caught: mine.reduce(function (s, r) { return s + r.caught; }, 0),
    hidden: mine.reduce(function (s, r) { return s + r.hidden; }, 0),
    peerTop: peerTop, selfTop: selfTop, teacherTop: teacherTop,
    simSelfPeer: similarity_(selfTop, peerTop, A.kx.catOf, partial),
    simTeacherPeer: similarity_(teacherTop, peerTop, A.kx.catOf, partial),
    simTeacherSelf: similarity_(teacherTop, selfTop, A.kx.catOf, partial),
    notes: A.notes.filter(function (n) { return n.to === num; }),
    flagged: A.flagged.filter(function (r) { return r.writer === num; })
  };
}

/** 같은 반 이름(3글자 이름은 성을 뗀 이름까지)을 '○○'로 가려서 외부(AI)로 보낼 문장을 만듦 */
function maskNames_(text, names) {
  let t = String(text || '');
  const parts = [];
  names.forEach(function (nm) {
    nm = String(nm || '').trim();
    if (nm.length >= 2) parts.push(nm);
    if (nm.length === 3) parts.push(nm.slice(1));
  });
  parts.sort(function (a, b) { return b.length - a.length; }).forEach(function (p) { t = t.split(p).join('○○'); });
  return t;
}

function aiPrompt_(s, num, A, cfg) {
  const names = Object.keys(A.nameOf).map(function (k) { return A.nameOf[k]; }).filter(String);
  const kw = function (counts, ids, n) { return ids.slice(0, n).map(function (id) { return A.kx.name(id) + '(' + counts[id] + ')'; }).join(', ') || '없음'; };
  const catTop = Object.keys(s.cats).sort(function (a, b) { return s.cats[b] - s.cats[a]; }).slice(0, 3);
  const lines = [
    '학생 ' + num + '번 자료 (마니또 관찰 ' + s.rounds + '회 참여)',
    '- 친구들이 고른 성격 키워드(횟수): ' + kw(s.peer, s.peerTop, 7),
    '- 본인이 고른 성격 키워드(횟수): ' + kw(s.self, s.selfTop, 5),
    '- 담임이 고른 성격 키워드(횟수): ' + kw(s.teacher, s.teacherTop, 5),
    '- 친구들 키워드가 많이 모인 영역: ' + (catTop.join(', ') || '없음'),
    '- 친구와 본인이 쓴 관찰 일화:',
  ];
  s.episodes.slice(-12).forEach(function (e) { lines.push('  · ' + maskNames_(e.text, names)); });
  lines.push('- 친구들이 보낸 칭찬 쪽지:');
  s.notes.slice(-8).forEach(function (n) { lines.push('  · ' + maskNames_(n.text, names)); });
  lines.push('- 담임 관찰 메모:');
  s.obs.filter(function (o) { return o.memo; }).forEach(function (o) { lines.push('  · ' + maskNames_(o.memo, names)); });
  if (cfg && cfg.memo) lines.push('- 담임 메모: ' + maskNames_(cfg.memo, names));
  return lines.join('\n');
}

/** 학생별 누적 리포트: 행동특성 및 종합의견 자료 */
function buildReport() {
  const n = buildReport_();
  ui_().alert('누적 리포트를 만들었습니다.', n + '명, 공개된 회차 기준입니다. 행특 초안과 담임 메모 열은 다시 만들어도 유지됩니다.', ui_().ButtonSet.OK);
}

function buildReport_() {
  const A = aggregate_();
  const keep = {};
  try {
    rows_(SH.REPORT).forEach(function (r) {
      if (r['번호'] !== '') keep[Number(r['번호'])] = { draft: r['행특 초안'] || '', memo: r['담임 메모'] || '' };
    });
  } catch (e) { /* 처음 만드는 경우 */ }
  const fmt = function (v) { return v === null || v === undefined ? '' : v; };
  const label = function (counts, ids, n) { return ids.slice(0, n).map(function (id) { return A.kx.name(id) + '(' + counts[id] + ')'; }).join(', '); };
  const data = students_().map(function (st) {
    const s = studentAgg_(A, st.num);
    const k = keep[st.num] || { draft: '', memo: '' };
    const common = s.peerTop.slice(0, 7).filter(function (id) { return s.selfTop.slice(0, 5).indexOf(id) >= 0; });
    const catTop = Object.keys(s.cats).sort(function (a, b) { return s.cats[b] - s.cats[a]; }).slice(0, 3);
    return [
      st.num, st.name, s.rounds, fmt(s.avgIndex), fmt(s.avgJigi), fmt(s.avgJipi), s.caught, s.hidden,
      label(s.peer, s.peerTop, 7), label(s.self, s.selfTop, 5), label(s.teacher, s.teacherTop, 5),
      fmt(s.simSelfPeer), fmt(s.simTeacherPeer), fmt(s.simTeacherSelf),
      common.map(A.kx.name).join(', '),
      catTop.map(function (c) { return c + '(' + s.cats[c] + ')'; }).join(', '),
      s.episodes.map(function (e) { return '[' + e.round + '회 ' + e.who + '] ' + e.text; }).join('\n'),
      s.notes.map(function (x) { return '[' + x.round + '회] ' + x.text; }).join('\n'),
      s.obs.filter(function (o) { return o.memo; }).map(function (o) { return '[' + o.date + '] ' + o.memo; }).join('\n'),
      s.peerTop.slice(0, 3).map(function (id) { return A.kx.byId[id] ? A.kx.byId[id].sentence : ''; }).join(' '),
      s.flagged.map(function (r) { return r.round + '회 ' + (r.target === st.num ? '자기' : A.nameOf[r.target]) + ': ' + r.flags + (r.excluded ? ' [제외]' : ''); }).join('\n'),
      aiPrompt_(s, st.num, A, { memo: k.memo }),
      k.draft, k.memo
    ];
  });
  const sh = rewriteSheet_(SH.REPORT, HEAD[SH.REPORT], data);
  if (data.length) sh.getRange(2, 1, data.length, HEAD[SH.REPORT].length).setWrap(true).setVerticalAlignment('top');
  return data.length;
}

/* ===================== AI 행특 초안 (Claude API) ===================== */
function setApiKey() {
  const ui = ui_();
  const r = ui.prompt('Anthropic API 키 설정',
    'console.anthropic.com에서 만든 API 키를 붙여넣으세요. 키는 시트가 아니라 이 스크립트의 속성(Script Properties)에만 저장됩니다.\n비워 두고 확인을 누르면 저장된 키를 지웁니다.',
    ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const v = r.getResponseText().trim();
  const props = PropertiesService.getScriptProperties();
  if (v) props.setProperty('ANTHROPIC_API_KEY', v); else props.deleteProperty('ANTHROPIC_API_KEY');
  ui.alert(v ? 'API 키를 저장했습니다.' : '저장된 API 키를 지웠습니다.');
}

function aiSystemPrompt_(limit) {
  return [
    '당신은 한국 고등학교 담임교사가 학교생활기록부 "행동특성 및 종합의견" 초안을 쓰도록 돕습니다.',
    '아래 규칙을 지켜 한 학생의 초안을 씁니다.',
    '1. 주어진 자료에 있는 내용만 근거로 씁니다. 자료에 없는 행동, 성과, 직책, 수상은 만들지 않습니다.',
    '2. 담임 메모와 담임 관찰 메모를 가장 중요한 근거로 삼고, 관찰 일화에서 성격이 드러나는 구체적 장면을 1~2개 넣습니다.',
    '3. "친구들이 평가함", "마니또", "키워드", "설문", "일치도"처럼 자료를 모은 방법을 드러내는 말은 쓰지 않습니다. 담임이 관찰한 행동처럼 씁니다.',
    '4. 학생과 친구의 이름, 학교 밖 기관이나 대회 이름은 쓰지 않습니다.',
    '5. 문장은 "~함", "~임", "~보임"처럼 명사형으로 끝내고, 장점 중심으로 쓰되 과장된 수식어는 피합니다.',
    '6. 공백 포함 ' + limit + '자 이내로 씁니다.',
    '7. 자료가 너무 적어 근거 있는 초안을 쓸 수 없으면 "자료 부족: " 뒤에 어떤 관찰이 더 필요한지 한 줄로 씁니다.',
    '초안 문장만 출력하고 제목이나 설명은 붙이지 않습니다.'
  ].join('\n');
}

function aiDrafts() {
  const ui = ui_();
  const key = PropertiesService.getScriptProperties().getProperty('ANTHROPIC_API_KEY');
  if (!key) return ui.alert('API 키가 없습니다', '[연말 자료] > AI API 키 설정에서 먼저 키를 저장하세요.\nAPI 키 없이 쓰려면 누적리포트의 AI 프롬프트 칸을 복사해 Claude에 직접 붙여넣으면 됩니다.', ui.ButtonSet.OK);
  const cfg = config_();
  const limit = num_(cfg['행특 글자 수'], 500);
  const model = String(cfg['AI 모델'] || 'claude-opus-5-5').trim();
  const todo = rows_(SH.REPORT).filter(function (r) { return String(r['AI 프롬프트']).trim() && !String(r['행특 초안']).trim() && Number(r['참여 회차']) > 0; });
  if (!todo.length) return ui.alert('초안을 만들 학생이 없습니다', '누적 리포트를 먼저 만들고, 행특 초안 칸이 비어 있는 학생만 처리합니다.', ui.ButtonSet.OK);
  const ok = ui.alert('AI 행특 초안 만들기',
    todo.length + '명의 자료를 Anthropic API(' + model + ')로 보냅니다. 학생 이름은 번호로 바꾸고 글 속 같은 반 이름은 "친구"로 가려서 보냅니다.\n' +
    '학교의 개인정보·AI 활용 지침을 확인한 뒤 진행하세요. API 사용 요금이 발생합니다. 계속할까요?', ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;

  const sh = sheet_(SH.REPORT);
  const col = headOf_(sh).indexOf('행특 초안') + 1;
  const started = Date.now();
  const errors = [];
  let done = 0;
  for (let i = 0; i < todo.length; i += 5) {
    if (Date.now() - started > 4.5 * 60 * 1000) break;
    const batch = todo.slice(i, i + 5);
    const reqs = batch.map(function (r) {
      return {
        url: 'https://api.anthropic.com/v1/messages', method: 'post', contentType: 'application/json', muteHttpExceptions: true,
        headers: { 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-beta': 'server-side-fallback-2026-07-01' },
        payload: JSON.stringify({
          model: model, max_tokens: 8000, fallbacks: 'default',
          system: aiSystemPrompt_(limit),
          messages: [{ role: 'user', content: String(r['AI 프롬프트']) }]
        })
      };
    });
    const resps = UrlFetchApp.fetchAll(reqs);
    resps.forEach(function (res, j) {
      const r = batch[j];
      let body = {};
      try { body = JSON.parse(res.getContentText()); } catch (e) { /* 아래에서 처리 */ }
      if (res.getResponseCode() !== 200) {
        errors.push(r['번호'] + '번: HTTP ' + res.getResponseCode() + ' ' + (body.error ? body.error.message : ''));
        return;
      }
      if (body.stop_reason === 'refusal') { errors.push(r['번호'] + '번: 모델이 요청을 거절함'); return; }
      const text = (body.content || []).filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('').trim();
      if (!text) { errors.push(r['번호'] + '번: 빈 응답 (' + body.stop_reason + ')'); return; }
      sh.getRange(r._row, col).setValue(text);
      done++;
    });
  }
  const left = todo.length - done - errors.length;
  ui.alert('AI 행특 초안', done + '명 완료' + (left > 0 ? ', ' + left + '명 남음 (다시 실행하면 이어서 처리)' : '') +
    (errors.length ? '\n\n오류:\n' + errors.join('\n') : '') + '\n\n초안은 반드시 담임이 사실을 확인하고 고쳐서 쓰세요.', ui.ButtonSet.OK);
}

/* ===================== 성격 카드 문서 (인쇄용) ===================== */
function makeCardsDoc() {
  const A = aggregate_();
  const cfg = config_();
  const title = '성격 카드 - ' + cfg['학급명'] + ' - ' + Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const doc = DocumentApp.create(title);
  const body = doc.getBody();
  const studs = students_();
  const period = A.open.length ? (Math.min.apply(null, A.open) + '~' + Math.max.apply(null, A.open) + '회차') : '';
  studs.forEach(function (st, i) {
    const s = studentAgg_(A, st.num);
    if (i > 0) body.appendPageBreak();
    body.appendParagraph(st.name + '의 성격 카드').setHeading(DocumentApp.ParagraphHeading.HEADING1);
    body.appendParagraph(cfg['학급명'] + ' ' + st.num + '번 · ' + period + ' · 참여 ' + s.rounds + '회' +
      (s.avgIndex !== null ? ' · 지피지기 평균 ' + s.avgIndex : ''));
    body.appendParagraph('친구들이 본 나').setHeading(DocumentApp.ParagraphHeading.HEADING2);
    body.appendParagraph(s.peerTop.map(function (id) { return A.kx.name(id) + ' ' + s.peer[id]; }).join('   ') || '아직 기록이 없어요');
    body.appendParagraph('내가 본 나').setHeading(DocumentApp.ParagraphHeading.HEADING2);
    body.appendParagraph(s.selfTop.slice(0, 6).map(function (id) { return A.kx.name(id) + ' ' + s.self[id]; }).join('   ') || '아직 기록이 없어요');
    const common = s.peerTop.filter(function (id) { return s.selfTop.indexOf(id) >= 0; });
    if (common.length) body.appendParagraph('친구도 나도 고른 키워드: ' + common.map(A.kx.name).join(', '));
    body.appendParagraph('담임이 본 나').setHeading(DocumentApp.ParagraphHeading.HEADING2);
    body.appendParagraph(s.teacherTop.slice(0, 6).map(A.kx.name).join(', ') || '담임 관찰 기록 없음');
    body.appendParagraph('강점 영역').setHeading(DocumentApp.ParagraphHeading.HEADING2);
    const max = Math.max.apply(null, [1].concat(A.kx.cats.map(function (c) { return s.cats[c] || 0; })));
    A.kx.cats.slice().sort(function (a, b) { return (s.cats[b] || 0) - (s.cats[a] || 0); }).slice(0, 5).forEach(function (c) {
      const v = s.cats[c] || 0;
      body.appendParagraph(c + '  ' + new Array(Math.round(v / max * 12) + 1).join('■') + ' ' + v);
    });
    body.appendParagraph('마니또 기록').setHeading(DocumentApp.ParagraphHeading.HEADING2);
    body.appendParagraph('마니또를 맞힌 횟수 ' + s.caught + '번 · 들키지 않은 횟수 ' + s.hidden + '번');
    if (s.notes.length) {
      body.appendParagraph('받은 칭찬 쪽지').setHeading(DocumentApp.ParagraphHeading.HEADING2);
      s.notes.slice(-5).forEach(function (n) { body.appendListItem(n.text); });
    }
  });
  doc.saveAndClose();
  try {
    const file = DriveApp.getFileById(doc.getId());
    const parents = DriveApp.getFileById(ss_().getId()).getParents();
    if (parents.hasNext()) file.moveTo(parents.next());
  } catch (e) { /* 폴더 이동 실패 시 내 드라이브에 그대로 둠 */ }
  ui_().alert('성격 카드 문서를 만들었습니다', title + '\n' + doc.getUrl(), ui_().ButtonSet.OK);
}

/* ===================== 규칙 분석 (수학 탐구) ===================== */
function minViolations_(n, k, ruleKey) {
  const people = [];
  for (let i = 1; i <= n; i++) people.push({ num: i });
  return makeAssignment_(people, k, [ruleKey], {}, { noise: false }).violations[ruleKey];
}

function primesBetween_(lo, hi) {
  const out = [];
  for (let p = Math.max(2, lo); p <= hi; p++) {
    let ok = true;
    for (let d = 2; d * d <= p; d++) if (p % d === 0) { ok = false; break; }
    if (ok) out.push(p);
  }
  return out;
}

function buildMathSheet() {
  const studs = students_();
  const nums = studs.map(function (s) { return s.num; }).sort(function (a, b) { return a - b; });
  const rows = [];
  rows.push(['규칙 분석: 번호 규칙으로 마니또를 배정할 수 있을까?', '', '', '', '', '']);
  rows.push(['학생을 점, "관찰한다"를 화살표로 놓으면 마니또 배정은 모든 점에서 화살표가 k개 나가고 k개 들어오는 방향 그래프입니다.', '', '', '', '', '']);
  rows.push(['아래 최소 예외 수는 최소비용 유량 알고리즘으로 구한 정확한 최솟값입니다. (k=1: 마니또 1명, k=2: 마니또 2명)', '', '', '', '', '']);
  rows.push(['', '', '', '', '', '']);
  rows.push(['[1] 우리 반 번호별 후보', '', '', '', '', '']);
  rows.push(['번호', '약수·배수 관계 후보 수', '약수·배수 관계 후보', '서로소 후보 수', '', '']);
  nums.forEach(function (a) {
    const dm = nums.filter(function (b) { return b !== a && (a % b === 0 || b % a === 0); });
    const cp = nums.filter(function (b) { return b !== a && gcd_(a, b) === 1; });
    rows.push([a, dm.length, dm.join(', '), cp.length, '', '']);
  });
  rows.push(['', '', '', '', '', '']);
  rows.push(['[2] 반 인원 n에 따른 최소 예외 수 (번호가 1~n일 때)', '', '', '', '', '']);
  rows.push(['n', '약수·배수 k=1', '약수·배수 k=2', '서로소 k=2', 'n/2 < p ≤ n 인 소수 개수', '그 소수들']);
  for (let n = 4; n <= 40; n++) {
    const ps = primesBetween_(Math.floor(n / 2) + 1, n);
    rows.push([n, minViolations_(n, 1, 'DIV_MULT'), minViolations_(n, 2, 'DIV_MULT'), minViolations_(n, 2, 'COPRIME'), ps.length, ps.join(', ')]);
  }
  let sh = ss_().getSheetByName(SH.MATH);
  if (!sh) sh = ss_().insertSheet(SH.MATH);
  sh.clear();
  sh.setFrozenRows(0);
  sh.getRange(1, 1, rows.length, 6).setValues(rows);
  sh.getRange(1, 1).setFontWeight('bold').setFontSize(13);
  rows.forEach(function (r, i) { if (/^\[\d\]/.test(String(r[0])) || r[0] === '번호' || r[0] === 'n') sh.getRange(i + 1, 1, 1, 6).setFontWeight('bold'); });
  ui_().alert('규칙분석 탭을 만들었습니다.', '[2]의 표에서 패턴을 찾아보세요. 예: 서로소 규칙은 왜 항상 0일까? 약수·배수 예외는 무엇과 관련 있을까?', ui_().ButtonSet.OK);
}

/* ===================== 웹앱 공통 ===================== */
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('마니또 지피지기')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function checkFails_(key) {
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get(key) || 0);
  if (fails >= 5) throw new Error('PIN을 5번 틀려 10분 동안 로그인할 수 없습니다.');
  return { fail: function () { cache.put(key, String(fails + 1), 600); } };
}

function selfPinOn_() { return isTrue_(config_()['학생 PIN 직접 만들기'], true); }

/** 김민수 -> 김○수 (첫 접속 때 본인 번호가 맞는지 확인용) */
function maskName_(name) {
  name = String(name || '');
  if (name.length <= 1) return name;
  if (name.length === 2) return name.charAt(0) + '○';
  return name.charAt(0) + new Array(name.length - 1).join('○') + name.charAt(name.length - 1);
}

function auth_(num, pin) {
  num = Number(num);
  pin = String(pin === null || pin === undefined ? '' : pin).trim();
  const guard = checkFails_('fail_' + num);
  const me = students_().filter(function (s) { return s.num === num; })[0];
  if (me && !me.pin) {
    // 웹앱 화면이 이 표시를 보고 PIN 만들기 화면으로 넘어감
    if (selfPinOn_()) throw new Error('PIN_NEW:' + maskName_(me.name));
    throw new Error('아직 PIN이 없어요. 선생님께 PIN을 받으세요.');
  }
  if (me && !pin) throw new Error('PIN을 입력하세요.');
  if (!me || me.pin !== pin) { guard.fail(); throw new Error('번호 또는 PIN이 맞지 않습니다.'); }
  return me;
}

function weakPin_(pin) {
  return /^(\d)\1{3}$/.test(pin) || '01234567890'.indexOf(pin) >= 0 || '09876543210'.indexOf(pin) >= 0;
}

/** 첫 접속: PIN 칸이 빈 학생이 스스로 PIN을 만듦 */
function apiCreatePin(num, pin) {
  num = Number(num);
  pin = String(pin || '').trim();
  if (!selfPinOn_()) throw new Error('선생님께 PIN을 받아 들어오세요.');
  if (!/^\d{4}$/.test(pin)) throw new Error('PIN은 숫자 4자리로 만드세요.');
  if (weakPin_(pin)) throw new Error('1111, 1234처럼 쉬운 PIN은 쓸 수 없어요.');
  withLock_(function () {
    const me = students_().filter(function (s) { return s.num === num; })[0];
    if (!me) throw new Error('번호를 다시 확인하세요.');
    if (me.pin) throw new Error('이미 PIN이 있어요. 기억나지 않으면 선생님께 말씀드리세요.');
    const sh = sheet_(SH.STUDENTS);
    sh.getRange(me._row, headOf_(sh).indexOf('PIN') + 1).setNumberFormat('@').setValue(pin);
    SpreadsheetApp.flush();
  });
  return true;
}

function authTeacher_(pin) {
  const guard = checkFails_('fail_teacher');
  const tpin = String(config_()['교사 PIN'] || '').trim();
  if (!tpin) throw new Error('설정 탭에 교사 PIN이 없습니다.');
  if (tpin !== String(pin).trim()) { guard.fail(); throw new Error('교사 PIN이 맞지 않습니다.'); }
  return true;
}

function roundInfo_(r) {
  return { no: r.no, status: r.status, start: fmtDate_(r.start), writeStart: fmtDate_(r.writeStart), end: fmtDate_(r.end), mission: r.mission, rules: r.rules };
}

function inPlay_(round) { return round && (round.status === STATUS.OBSERVE || round.status === STATUS.WRITE); }

/* ===================== 학생 API ===================== */
function apiBoot(num, pin) {
  const me = auth_(num, pin);
  const cfg = config_();
  const round = currentRound_();
  const nameOf = nameMap_();
  const studs = students_();
  const out = {
    version: VERSION,
    me: { num: me.num, name: me.name, mbti: me.mbti },
    className: String(cfg['학급명'] || ''),
    k: num_(cfg['마니또 수'], 2),
    minPick: num_(cfg['최소 선택'], 3), maxPick: num_(cfg['최대 선택'], 10),
    shuffle: isTrue_(cfg['키워드 순서 섞기'], true),
    mbtiInput: isTrue_(cfg['MBTI 학생 입력'], true),
    cardOpen: isTrue_(cfg['성격 카드 공개'], true),
    noteMax: num_(cfg['쪽지 최대 개수'], 3),
    noteNow: isTrue_(cfg['쪽지 즉시 배달'], false),
    bonusGuess: num_(cfg['맞히기 보너스'], 0), bonusHide: num_(cfg['은신 보너스'], 0),
    keywords: keywords_().map(function (k) { return { id: k.id, cat: k.cat, name: k.name, desc: k.desc }; }),
    classList: studs.filter(function (s) { return s.num !== me.num; }).map(function (s) { return { num: s.num, name: s.name }; }),
    round: null, revealed: false, manitos: [], saved: {}, guess: [], notesSent: [], inbox: [],
    openRounds: openRoundNos_()
  };
  if (round) {
    out.round = roundInfo_(round);
    const mine = assigns_(round.no).filter(function (a) { return a.o === me.num; });
    out.revealed = mine.length > 0 && mine.every(function (a) { return a.seen; });
    if (out.revealed) out.manitos = mine.map(function (a) { return { num: a.t, name: nameOf[a.t] }; });
    respAll_().forEach(function (r) {
      if (r.round === round.no && r.writer === me.num) out.saved[r.target] = { ids: r.ids, note: r.note };
    });
    out.guess = guessMap_(round.no)[me.num] || [];
    const notes = notesAll_().filter(function (n) { return n.round === round.no; });
    out.notesSent = notes.filter(function (n) { return n.from === me.num; }).map(function (n) { return { to: n.to, toName: nameOf[n.to], text: n.text, at: n.at }; });
    if (isTrue_(cfg['쪽지 즉시 배달'], false)) {
      out.inbox = notes.filter(function (n) { return n.to === me.num && n.visible; }).map(function (n) { return { text: n.text, at: n.at }; });
    }
  }
  return out;
}

function apiReveal(num, pin) {
  const me = auth_(num, pin);
  const round = currentRound_();
  if (!round) throw new Error('진행 중인 회차가 없습니다.');
  const nameOf = nameMap_();
  return withLock_(function () {
    const mine = assigns_(round.no).filter(function (a) { return a.o === me.num; });
    if (!mine.length) throw new Error('이번 회차에 배정된 마니또가 없습니다. 선생님께 문의하세요.');
    mine.forEach(function (a) { if (!a.seen) setCell_(SH.ASSIGN, a._row, '확인시각', new Date()); });
    return mine.map(function (a) { return { num: a.t, name: nameOf[a.t] }; });
  });
}

function apiSetMbti(num, pin, mbti) {
  const me = auth_(num, pin);
  if (!isTrue_(config_()['MBTI 학생 입력'], true)) throw new Error('MBTI 입력이 꺼져 있습니다.');
  const v = mbti ? normMbti_(mbti) : '';
  if (mbti && !v) throw new Error('MBTI 형식이 올바르지 않습니다.');
  setCell_(SH.STUDENTS, me._row, 'MBTI', v);
  return v;
}

/**
 * 관찰 기록 저장. meta = { sec: 처음 화면을 연 뒤 저장까지 걸린 초, pos: 선택한 순서대로의 화면 위치 }
 */
function apiSave(num, pin, targetNum, ids, note, meta) {
  const me = auth_(num, pin);
  const cfg = config_();
  const round = currentRound_();
  if (!round || round.status !== STATUS.WRITE) throw new Error('지금은 관찰 기록을 쓸 수 있는 기간이 아닙니다.');
  targetNum = Number(targetNum);
  meta = meta || {};
  const mine = assigns_(round.no).filter(function (a) { return a.o === me.num; });
  if (targetNum !== me.num && !mine.some(function (a) { return a.t === targetNum; })) throw new Error('내 마니또가 아닙니다.');
  const kx = kwIndex_(keywords_());
  const clean = [];
  (ids || []).map(Number).forEach(function (id) { if (kx.byId[id] && clean.indexOf(id) < 0) clean.push(id); });
  const minP = num_(cfg['최소 선택'], 3), maxP = num_(cfg['최대 선택'], 10);
  if (clean.length < minP || clean.length > maxP) throw new Error(minP + '개 이상 ' + maxP + '개 이하로 골라 주세요.');
  const text = String(note || '').trim().slice(0, 200);
  const nameOf = nameMap_();

  return withLock_(function () {
    const all = respAll_();
    const existing = all.filter(function (r) { return r.round === round.no && r.writer === me.num && r.target === targetNum; })[0];
    // 성의 없는 제출 신호
    const flags = [];
    const sec = Math.max(0, Math.round(Number(meta.sec) || 0));
    if (!existing && sec > 0 && sec < num_(cfg['최소 작성 시간(초)'], 20)) flags.push('빠른 제출(' + sec + '초)');
    const prevFast = existing && existing.flags.match(/빠른 제출\(\d+초\)/);
    if (prevFast) flags.push(prevFast[0]); // 다시 저장해도 첫 제출이 빨랐다는 표시는 남김
    if (isSequential_(meta.pos)) flags.push('화면 순서대로 선택');
    if (targetNum !== me.num) {
      const prevNos = rounds_().map(function (r) { return r.no; }).filter(function (n) { return n < round.no; });
      const prevNo = prevNos.length ? Math.max.apply(null, prevNos) : -1;
      all.forEach(function (r) {
        if (r.writer !== me.num || r.target === me.num) return;
        if (r.round === round.no && r.target !== targetNum && jaccard_(clean, r.ids) >= 0.8) flags.push('두 마니또 묘사가 거의 같음');
        if (r.round === prevNo && jaccard_(clean, r.ids) >= 0.8) flags.push('지난 회차 묘사와 거의 같음');
      });
      const selfR = all.filter(function (r) { return r.round === round.no && r.writer === me.num && r.target === me.num; })[0];
      if (selfR && jaccard_(clean, selfR.ids) === 1) flags.push('자기 묘사와 같음');
    }
    const uniq = flags.filter(function (f, i) { return flags.indexOf(f) === i; });
    const obj = {
      '제출시각': now_(), '회차': round.no, '작성자번호': me.num, '작성자': me.name, '대상번호': targetNum, '대상': nameOf[targetNum],
      '유형': targetNum === me.num ? '자기' : '마니또', '키워드ID': clean.join(', '), '키워드': clean.map(kx.name).join(', '), '관찰 일화': text,
      '확인 필요': uniq.join(', ')
    };
    if (!existing) obj['작성시간(초)'] = sec;
    writeObj_(SH.RESP, existing ? existing._row : null, obj, true);
    return { ids: clean, note: text };
  });
}

function apiGuess(num, pin, nums) {
  const me = auth_(num, pin);
  const cfg = config_();
  const round = currentRound_();
  if (!inPlay_(round)) throw new Error('지금은 마니또를 추측할 수 없습니다.');
  const k = num_(cfg['마니또 수'], 2);
  const valid = students_().map(function (s) { return s.num; });
  const clean = [];
  (nums || []).map(Number).forEach(function (n) { if (n !== me.num && valid.indexOf(n) >= 0 && clean.indexOf(n) < 0) clean.push(n); });
  if (clean.length !== k) throw new Error('나를 관찰한다고 생각하는 친구 ' + k + '명을 골라 주세요.');
  const nameOf = nameMap_();
  return withLock_(function () {
    const ex = guessAll_().filter(function (g) { return g.round === round.no && g.guesser === me.num; })[0];
    writeObj_(SH.GUESS, ex ? ex._row : null, {
      '시각': now_(), '회차': round.no, '추측자번호': me.num, '추측자': me.name,
      '추측번호': clean.join(', '), '추측': clean.map(function (n) { return nameOf[n]; }).join(', ')
    }, true);
    return clean;
  });
}

function apiSendNote(num, pin, targetNum, text) {
  const me = auth_(num, pin);
  const cfg = config_();
  const round = currentRound_();
  if (!inPlay_(round)) throw new Error('지금은 쪽지를 보낼 수 없습니다.');
  targetNum = Number(targetNum);
  const mine = assigns_(round.no).filter(function (a) { return a.o === me.num; });
  if (!mine.some(function (a) { return a.t === targetNum; })) throw new Error('내 마니또에게만 보낼 수 있어요.');
  if (!mine.every(function (a) { return a.seen; })) throw new Error('먼저 마니또를 확인하세요.');
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length < 5) throw new Error('5자 이상 써 주세요.');
  if (t.length > 150) throw new Error('150자 이내로 써 주세요.');
  const squeezed = t.replace(/[\s.,!?~^]/g, '');
  if (BAD_WORDS.some(function (w) { return squeezed.indexOf(w) >= 0; })) throw new Error('칭찬 쪽지에 어울리지 않는 말이 들어 있어요.');
  const nameOf = nameMap_();
  return withLock_(function () {
    const notes = notesAll_().filter(function (n) { return n.round === round.no && n.from === me.num; });
    if (notes.filter(function (n) { return n.to === targetNum; }).length >= num_(cfg['쪽지 최대 개수'], 3)) throw new Error('이번 회차에 이 친구에게 보낼 수 있는 쪽지를 다 썼어요.');
    writeObj_(SH.NOTES, null, { '시각': now_(), '회차': round.no, '보낸이번호': me.num, '보낸이': me.name, '받는이번호': targetNum,
      '받는이': nameOf[targetNum], '내용': t, '공개': 'TRUE' }, true);
    return notesAll_().filter(function (n) { return n.round === round.no && n.from === me.num; })
      .map(function (n) { return { to: n.to, toName: nameOf[n.to], text: n.text, at: n.at }; });
  });
}

function apiResult(num, pin, roundNo) {
  const me = auth_(num, pin);
  const cfg = config_();
  roundNo = Number(roundNo);
  if (openRoundNos_().indexOf(roundNo) < 0) throw new Error('아직 결과가 공개되지 않은 회차입니다.');
  const kx = kwIndex_(keywords_());
  const partial = num_(cfg['영역 일치 점수'], 0.5);
  const resp = respMap_(roundNo);
  const assigns = assigns_(roundNo);
  const guesses = guessMap_(roundNo);
  const nameOf = nameMap_();
  const reveal = isTrue_(cfg['관찰자 공개'], true);
  const self = resp[me.num + '>' + me.num] || [];
  const selfCats = self.map(function (id) { return kx.catOf[id]; });
  const observers = assigns.filter(function (a) { return a.t === me.num; }).map(function (a) { return a.o; });

  const received = observers.map(function (o, i) {
    const ids = resp[o + '>' + me.num] || [];
    return {
      who: reveal ? nameOf[o] : '마니또 ' + (i + 1),
      score: similarity_(self, ids, kx.catOf, partial),
      keywords: ids.map(function (id) {
        return { name: kx.name(id), match: self.indexOf(id) >= 0 ? 'exact' : selfCats.indexOf(kx.catOf[id]) >= 0 ? 'cat' : '' };
      })
    };
  });
  const receivedIds = {};
  observers.forEach(function (o) { (resp[o + '>' + me.num] || []).forEach(function (id) { receivedIds[id] = true; }); });
  const given = assigns.filter(function (a) { return a.o === me.num; }).map(function (a) {
    const mine = resp[me.num + '>' + a.t] || [];
    const theirs = resp[a.t + '>' + a.t] || [];
    const theyGuessed = guesses[a.t] || [];
    return {
      name: nameOf[a.t], score: similarity_(mine, theirs, kx.catOf, partial), wrote: mine.length > 0, theirDone: theirs.length > 0,
      hits: mine.filter(function (id) { return theirs.indexOf(id) >= 0; }).map(kx.name),
      guessed: theyGuessed.length > 0, caughtMe: theyGuessed.indexOf(me.num) >= 0
    };
  });
  const myGuess = guesses[me.num] || [];
  const all = results_();
  const row = all.filter(function (r) { return r.round === roundNo && r.num === me.num; })[0] || {};
  const nv = function (v) { return v === undefined ? null : v; };
  const notes = notesAll_().filter(function (n) { return n.round === roundNo && n.to === me.num && n.visible; })
    .map(function (n) { return { text: n.text, from: reveal ? nameOf[n.from] : '' }; });
  const openNos = openRoundNos_();
  return {
    round: roundNo, reveal: reveal,
    jigi: nv(row.jigi), jipi: nv(row.jipi), index: nv(row.index), bonus: row.bonus || 0, final: nv(row.final), rank: row.rank || null,
    rankedCount: all.filter(function (r) { return r.round === roundNo && r.rank; }).length,
    self: self.map(function (id) { return { name: kx.name(id), hit: !!receivedIds[id] }; }),
    received: received, given: given, notes: notes,
    guess: {
      made: myGuess.length > 0,
      correct: myGuess.filter(function (g) { return observers.indexOf(g) >= 0; }).length,
      list: reveal ? myGuess.map(function (g) { return { name: nameOf[g], correct: observers.indexOf(g) >= 0 }; }) : []
    },
    history: all.filter(function (r) { return r.num === me.num && openNos.indexOf(r.round) >= 0; })
      .sort(function (a, b) { return a.round - b.round; })
      .map(function (r) { return { round: r.round, index: r.index, final: r.final, rank: r.rank }; })
  };
}

function apiRanking(num, pin, mode, roundNo) {
  const me = auth_(num, pin);
  const cfg = config_();
  const topN = num_(cfg['랭킹 공개 인원'], 10);
  const nameOf = nameMap_();
  const open = openRoundNos_();
  if (!open.length) return { mode: mode, rounds: [], list: [], mine: null, total: 0, topN: topN };
  const res = results_().filter(function (r) { return open.indexOf(r.round) >= 0; });
  const pack = function (x) {
    return { rank: x.rank, name: nameOf[x.num], index: x.index, final: x.final, bonus: x.bonus, jigi: x.jigi, jipi: x.jipi,
      caught: x.caught, hidden: x.hidden, n: x.n || 1, me: x.num === me.num };
  };
  const cut = function (list) { return list.filter(function (x) { return !topN || x.rank <= topN; }).map(pack); };
  if (mode === 'detective') {
    const agg = {};
    res.forEach(function (r) {
      const a = agg[r.num] = agg[r.num] || { num: r.num, caught: 0, hidden: 0 };
      a.caught += r.caught; a.hidden += r.hidden;
    });
    const arr = Object.keys(agg).map(function (k) { return agg[k]; });
    const det = arr.map(function (a) { return { num: a.num, caught: a.caught, hidden: a.hidden, final: a.caught }; }).filter(function (a) { return a.caught > 0; });
    const agt = arr.map(function (a) { return { num: a.num, caught: a.caught, hidden: a.hidden, final: a.hidden }; }).filter(function (a) { return a.hidden > 0; });
    rankRows_(det, 'final'); rankRows_(agt, 'final');
    det.sort(function (a, b) { return a.rank - b.rank; }); agt.sort(function (a, b) { return a.rank - b.rank; });
    return { mode: mode, rounds: open, topN: topN, detectives: cut(det), agents: cut(agt) };
  }
  let list;
  if (mode === 'total') {
    const agg = {};
    res.forEach(function (r) {
      if (r.final === null) return;
      const a = agg[r.num] = agg[r.num] || { num: r.num, s: 0, si: 0, n: 0, sj: 0, nj: 0, sp: 0, np: 0, caught: 0, hidden: 0, bonus: 0 };
      a.s += r.final; a.si += r.index; a.n++; a.caught += r.caught; a.hidden += r.hidden; a.bonus += r.bonus;
      if (r.jigi !== null) { a.sj += r.jigi; a.nj++; }
      if (r.jipi !== null) { a.sp += r.jipi; a.np++; }
    });
    list = Object.keys(agg).map(function (k) {
      const a = agg[k];
      return { num: a.num, final: round1_(a.s / a.n), index: round1_(a.si / a.n), bonus: round1_(a.bonus / a.n),
        jigi: a.nj ? round1_(a.sj / a.nj) : null, jipi: a.np ? round1_(a.sp / a.np) : null, n: a.n, caught: a.caught, hidden: a.hidden };
    });
    list = rankRows_(list, 'final');
  } else {
    roundNo = Number(roundNo) || open[open.length - 1];
    list = res.filter(function (r) { return r.round === roundNo && r.rank; }).sort(function (a, b) { return a.rank - b.rank; });
  }
  const mine = list.filter(function (x) { return x.num === me.num; })[0];
  return { mode: mode, round: roundNo || null, rounds: open, total: list.length, topN: topN, list: cut(list), mine: mine ? pack(mine) : null };
}

/** 나의 성격 카드 (공개된 회차 누적) */
function apiCard(num, pin) {
  const me = auth_(num, pin);
  const cfg = config_();
  if (!isTrue_(cfg['성격 카드 공개'], true)) throw new Error('성격 카드는 아직 공개되지 않았어요.');
  const A = aggregate_();
  const s = studentAgg_(A, me.num);
  const list = function (counts, ids, n) { return ids.slice(0, n).map(function (id) { return { name: A.kx.name(id), count: counts[id] }; }); };
  const best = s.results.filter(function (r) { return r.index !== null; }).sort(function (a, b) { return b.index - a.index; })[0];
  return {
    name: me.name, num: me.num, className: String(cfg['학급명'] || ''),
    period: A.open.length ? Math.min.apply(null, A.open) + '~' + Math.max.apply(null, A.open) + '회차' : '',
    rounds: s.rounds, avgIndex: s.avgIndex, avgJigi: s.avgJigi, avgJipi: s.avgJipi,
    best: best ? { round: best.round, index: best.index } : null,
    peer: list(s.peer, s.peerTop, 12), self: list(s.self, s.selfTop, 8),
    common: s.peerTop.filter(function (id) { return s.selfTop.indexOf(id) >= 0; }).map(A.kx.name),
    teacher: isTrue_(cfg['담임 관찰 학생 공개'], false) ? list(s.teacher, s.teacherTop, 6) : null,
    areas: A.kx.cats.map(function (c) { return { cat: c, count: s.cats[c] || 0 }; }),
    caught: s.caught, hidden: s.hidden,
    notes: s.notes.slice(-6).map(function (n) { return n.text; })
  };
}

/* ===================== 담임 API ===================== */
function apiTeacherBoot(pin) {
  authTeacher_(pin);
  const cfg = config_();
  const round = currentRound_();
  const studs = students_();
  const out = {
    version: VERSION, className: String(cfg['학급명'] || ''), round: round ? roundInfo_(round) : null,
    keywords: keywords_().map(function (k) { return { id: k.id, cat: k.cat, name: k.name, desc: k.desc }; }),
    students: []
  };
  const tobs = tobsAll_();
  const resp = respAll_();
  const assigns = round ? assigns_(round.no) : [];
  const guesses = round ? guessMap_(round.no) : {};
  const notes = round ? notesAll_().filter(function (n) { return n.round === round.no; }) : [];
  out.students = studs.map(function (s) {
    const mine = assigns.filter(function (a) { return a.o === s.num; });
    const rr = resp.filter(function (r) { return round && r.round === round.no && r.writer === s.num; });
    return {
      num: s.num, name: s.name, noPin: !s.pin,
      revealed: mine.length > 0 && mine.every(function (a) { return a.seen; }),
      selfDone: rr.some(function (r) { return r.target === s.num; }),
      peerDone: rr.filter(function (r) { return r.target !== s.num; }).length, peerTotal: mine.length,
      guessed: !!guesses[s.num], notesSent: notes.filter(function (n) { return n.from === s.num; }).length,
      flags: resp.filter(function (r) { return r.writer === s.num && r.flags && !r.excluded; }).length,
      obsCount: tobs.filter(function (o) { return o.num === s.num; }).length
    };
  });
  return out;
}

function apiTeacherStudent(pin, num) {
  authTeacher_(pin);
  num = Number(num);
  const A = aggregate_();
  const s = studentAgg_(A, num);
  const list = function (counts, ids, n) { return ids.slice(0, n).map(function (id) { return { id: id, name: A.kx.name(id), count: counts[id] }; }); };
  const allNotes = notesAll_().filter(function (n) { return n.to === num; });
  return {
    num: num, name: A.nameOf[num],
    rounds: s.rounds, avgIndex: s.avgIndex, avgJigi: s.avgJigi, avgJipi: s.avgJipi, caught: s.caught, hidden: s.hidden,
    self: list(s.self, s.selfTop, 8), peer: list(s.peer, s.peerTop, 8), teacher: list(s.teacher, s.teacherTop, 8),
    sims: { selfPeer: s.simSelfPeer, teacherPeer: s.simTeacherPeer, teacherSelf: s.simTeacherSelf },
    areas: A.kx.cats.map(function (c) { return { cat: c, count: s.cats[c] || 0 }; }),
    results: s.results.map(function (r) { return { round: r.round, index: r.index, final: r.final, rank: r.rank }; }),
    episodes: s.episodes.slice().reverse(),
    notes: allNotes.slice().reverse().map(function (n) { return { row: n._row, round: n.round, text: n.text, from: A.nameOf[n.from], visible: n.visible }; }),
    flagged: s.flagged.slice().reverse().map(function (r) {
      return { row: r._row, round: r.round, target: r.target === num ? '자기' : A.nameOf[r.target], flags: r.flags, excluded: r.excluded, sec: r.sec };
    }),
    obs: s.obs.slice().reverse().map(function (o) { return { date: o.date, keywords: o.ids.map(A.kx.name), memo: o.memo }; })
  };
}

function apiTeacherSaveObs(pin, num, ids, memo) {
  authTeacher_(pin);
  num = Number(num);
  const nameOf = nameMap_();
  if (!nameOf[num]) throw new Error('학생을 찾을 수 없습니다.');
  const kx = kwIndex_(keywords_());
  const clean = [];
  (ids || []).map(Number).forEach(function (id) { if (kx.byId[id] && clean.indexOf(id) < 0) clean.push(id); });
  const m = String(memo || '').trim().slice(0, 500);
  if (!clean.length && !m) throw new Error('키워드를 고르거나 메모를 써 주세요.');
  withLock_(function () {
    writeObj_(SH.TOBS, null, { '날짜': Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), '번호': num, '이름': nameOf[num],
      '키워드ID': clean.join(', '), '키워드': clean.map(kx.name).join(', '), '메모': m }, true);
  });
  return apiTeacherStudent(pin, num);
}

function apiTeacherSetExclude(pin, row, excluded) {
  authTeacher_(pin);
  row = Number(row);
  if (!(row >= 2 && row <= sheet_(SH.RESP).getLastRow())) throw new Error('잘못된 행입니다.');
  setCell_(SH.RESP, row, '제외', excluded ? 'TRUE' : 'FALSE');
  recomputeAll_();
  return true;
}

function apiTeacherSetNoteVisible(pin, row, visible) {
  authTeacher_(pin);
  row = Number(row);
  if (!(row >= 2 && row <= sheet_(SH.NOTES).getLastRow())) throw new Error('잘못된 행입니다.');
  setCell_(SH.NOTES, row, '공개', visible ? 'TRUE' : 'FALSE');
  return true;
}
