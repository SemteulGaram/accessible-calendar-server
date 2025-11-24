# Accessible Calendar Server

시각장애인을 위한 접근성 캘린더 애플리케이션의 백엔드 서버입니다.

## 🎯 주요 기능

- **OpenAI 기반 음성 명령 파싱**: 사용자의 음성 입력에서 일정 날짜, 시간, 내용을 추출
- **대화형 인터페이스**: 누락된 정보를 자동으로 되물어 완전한 일정 정보 수집
- **CORS 지원**: 프론트엔드 애플리케이션과의 안전한 통신
- **TypeScript**: 타입 안전성 보장

## 📦 기술 스택

- **Runtime**: Node.js (ES Modules)
- **Language**: TypeScript 5.9
- **Framework**: Express.js 5.1
- **AI**: OpenAI GPT-4
- **Package Manager**: pnpm 10.14

## 🚀 시작하기

### 1. 의존성 설치

```bash
pnpm install
```

### 2. 환경 변수 설정

`.env` 파일을 생성하고 다음 내용을 입력하세요:

```env
# Server Configuration
PORT=3001
NODE_ENV=development

# OpenAI API Configuration
OPENAI_API_KEY=your_actual_openai_api_key_here

# CORS Configuration
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:3001
```

**중요**: OpenAI API 키는 [OpenAI Platform](https://platform.openai.com/api-keys)에서 발급받을 수 있습니다.

### 3. 개발 서버 실행

```bash
pnpm dev
```

서버가 `http://localhost:3001`에서 실행됩니다.

### 4. 프로덕션 빌드

```bash
# TypeScript 컴파일
pnpm build

# 빌드된 파일 실행
pnpm start
```

## 📡 API 엔드포인트

### Health Check
```http
GET /health
```

서버 상태를 확인합니다.

**응답 예시**:
```json
{
  "success": true,
  "message": "Accessible Calendar Server is running",
  "timestamp": "2025-11-09T12:00:00.000Z"
}
```

### 음성 명령 파싱
```http
POST /api/voice/parse
Content-Type: application/json

{
  "transcript": "내일 오후 3시에 치과 예약",
  "conversationHistory": [
    {
      "role": "user",
      "content": "일정 추가"
    },
    {
      "role": "assistant",
      "content": "언제 일정을 추가하시겠습니까?"
    }
  ]
}
```

**응답 예시 1 - 완전한 정보**:
```json
{
  "success": true,
  "data": {
    "date": "2025-11-10",
    "time": "15:00",
    "title": "치과 예약",
    "missing": [],
    "question": null,
    "complete": true
  },
  "message": "일정 정보를 모두 추출했습니다."
}
```

**응답 예시 2 - 불완전한 정보**:
```json
{
  "success": true,
  "data": {
    "date": "2025-11-10",
    "time": null,
    "title": null,
    "missing": ["time", "title"],
    "question": "몇 시로 설정하시겠습니까?",
    "complete": false
  },
  "message": "2개의 정보가 필요합니다."
}
```

### OpenAI 연결 테스트
```http
GET /api/voice/test
```

OpenAI API 연결 상태를 확인합니다.

## 🗂️ 프로젝트 구조

```
accessible-calendar-server/
├── src/
│   ├── config/
│   │   └── env.ts              # 환경 변수 설정
│   ├── controllers/
│   │   └── voice.controller.ts # 음성 명령 API 라우터
│   ├── middleware/
│   │   └── error-handler.ts    # 에러 핸들링
│   ├── services/
│   │   └── openai.service.ts   # OpenAI API 통합
│   ├── types/
│   │   └── index.ts            # TypeScript 타입 정의
│   ├── app.ts                  # Express 앱 설정
│   └── server.ts               # 서버 엔트리포인트
├── .env                        # 환경 변수 (Git 제외)
├── .env.example                # 환경 변수 템플릿
├── .gitignore                  # Git 제외 파일
├── nodemon.json                # Nodemon 설정
├── package.json                # 패키지 설정
├── tsconfig.json               # TypeScript 설정
└── README.md                   # 이 파일
```

## 🧪 테스트

개발 중 서버가 실행된 상태에서 다음과 같이 테스트할 수 있습니다:

### 1. Health Check 테스트
```bash
curl http://localhost:3001/health
```

### 2. OpenAI 연결 테스트
```bash
curl http://localhost:3001/api/voice/test
```

### 3. 음성 명령 파싱 테스트
```bash
curl -X POST http://localhost:3001/api/voice/parse \
  -H "Content-Type: application/json" \
  -d "{\"transcript\": \"내일 오후 3시에 치과 예약\"}"
```

## 🔒 보안

- ✅ API 키는 `.env` 파일에서 관리하며 Git에 포함되지 않습니다
- ✅ CORS 설정으로 허용된 오리진만 접근 가능합니다
- ✅ 환경 변수 검증 로직이 서버 시작 시 실행됩니다
- ✅ 에러 메시지에서 민감한 정보를 노출하지 않습니다

## 📝 사용 예시

### 대화형 일정 추가 시나리오

**1단계**: 사용자가 "일정 추가"라고 말함
```json
POST /api/voice/parse
{ "transcript": "일정 추가" }

→ {
  "date": null,
  "time": null,
  "title": null,
  "missing": ["date", "time", "title"],
  "question": "언제 일정을 추가하시겠습니까?"
}
```

**2단계**: 사용자가 "내일"이라고 답함
```json
POST /api/voice/parse
{
  "transcript": "내일",
  "conversationHistory": [
    { "role": "user", "content": "일정 추가" },
    { "role": "assistant", "content": "언제 일정을 추가하시겠습니까?" }
  ]
}

→ {
  "date": "2025-11-10",
  "time": null,
  "title": null,
  "missing": ["time", "title"],
  "question": "몇 시로 설정하시겠습니까?"
}
```

**3단계**: 사용자가 "오후 3시"라고 답함
```json
POST /api/voice/parse
{
  "transcript": "오후 3시",
  "conversationHistory": [...]
}

→ {
  "date": "2025-11-10",
  "time": "15:00",
  "title": null,
  "missing": ["title"],
  "question": "어떤 일정인가요?"
}
```

**4단계**: 사용자가 "치과 예약"이라고 답함
```json
POST /api/voice/parse
{
  "transcript": "치과 예약",
  "conversationHistory": [...]
}

→ {
  "date": "2025-11-10",
  "time": "15:00",
  "title": "치과 예약",
  "missing": [],
  "question": null,
  "complete": true
}
```

## 🛠️ 개발

### 스크립트 명령어

- `pnpm dev` - 개발 서버 실행 (nodemon 사용, 파일 변경 시 자동 재시작)
- `pnpm build` - TypeScript → JavaScript 컴파일
- `pnpm start` - 프로덕션 서버 실행
- `pnpm type-check` - TypeScript 타입 체크만 실행 (빌드 없이)

### 코드 구조 규칙

- **ES Modules**: `import/export` 사용, `.js` 확장자 명시 필요
- **TypeScript Strict Mode**: 엄격한 타입 검사
- **Async/Await**: 비동기 작업에 async/await 사용
- **Error Handling**: `asyncHandler`로 모든 비동기 라우트 핸들러 감싸기

## 🔮 향후 계획

- [ ] 데이터베이스 연동 (PostgreSQL / MongoDB)
- [ ] CRUD API 엔드포인트 추가 (일정 생성, 조회, 수정, 삭제)
- [ ] 사용자 인증 시스템
- [ ] Rate limiting 추가
- [ ] 로깅 시스템 구축 (Winston / Pino)
- [ ] 단위 테스트 작성 (Jest / Vitest)
- [ ] API 문서 자동화 (Swagger / OpenAPI)
- [ ] Docker 컨테이너화
- [ ] CI/CD 파이프라인 설정

## 📄 라이선스

ISC

## 🤝 기여

이 프로젝트는 시각장애인의 일정 관리를 돕기 위한 접근성 중심 애플리케이션입니다.
