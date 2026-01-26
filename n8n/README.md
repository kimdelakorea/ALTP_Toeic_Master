# n8n 워크플로우 설정 가이드

TOEIC Master 백엔드용 n8n 워크플로우 설정 가이드입니다.

## 사전 요구사항

- n8n Cloud 계정 또는 Self-hosted n8n 인스턴스
- Upstage API Key: `up_pB5VlTmHjOmXPTSSPOzUmM9ZKxasg`

## 1. Credentials 설정

### Upstage API Credential 생성

1. n8n → Settings → Credentials → Add Credential
2. Type: **Header Auth**
3. Name: `Upstage API`
4. Header Name: `Authorization`
5. Header Value: `Bearer up_pB5VlTmHjOmXPTSSPOzUmM9ZKxasg`

## 2. 워크플로우 목록

| 워크플로우 | Webhook Path | 설명 |
|-----------|--------------|------|
| vocab-search | `/webhook/vocab-search` | 단어 분석 |
| extract-question | `/webhook/extract-question` | 이미지 OCR + 문제 파싱 |
| suggested-vocab | `/webhook/suggested-vocab` | 핵심 어휘 추출 |
| tutor | `/webhook/tutor` | AI 튜터 대화 |
| analyze-environment | `/webhook/analyze-environment` | 환경 분석 |

## 3. 워크플로우 Import

1. n8n → Workflows → Import from File
2. `workflows/` 폴더의 JSON 파일들을 순서대로 Import
3. 각 워크플로우에서 Credential 연결 확인
4. 워크플로우 Active 상태로 변경

## 4. API 엔드포인트 사양

### 4.1 Chat Completions API (텍스트 생성)

```
Endpoint: https://api.upstage.ai/v1/chat/completions
Method: POST
Content-Type: application/json
Authorization: Bearer {API_KEY}
```

**요청 형식:**
```json
{
  "model": "solar-pro2",
  "messages": [
    {"role": "system", "content": "시스템 지시사항"},
    {"role": "user", "content": "사용자 메시지"}
  ],
  "temperature": 0.7,
  "max_tokens": 2048
}
```

### 4.2 Document OCR API (이미지 텍스트 추출)

```
Endpoint: https://api.upstage.ai/v1/document-digitization
Method: POST
Content-Type: multipart/form-data
Authorization: Bearer {API_KEY}
```

**요청 형식:**
- `document`: 파일 바이너리 (이미지/PDF)
- `model`: "ocr"

## 5. HTTP Request 노드 설정

### 공통 Chat API 설정

```
Method: POST
URL: https://api.upstage.ai/v1/chat/completions
Authentication: Predefined Credential Type → Header Auth → Upstage API
Headers:
  Content-Type: application/json
Body (JSON):
{
  "model": "solar-pro2",
  "messages": [...],
  "temperature": 0.7
}
```

### Document OCR 노드 설정

```
Method: POST
URL: https://api.upstage.ai/v1/document-digitization
Authentication: Header Auth → Upstage API
Body Content Type: Multipart Form Data
Body Parameters:
  - model: ocr
  - document: (binary data from previous node)
```

## 6. 프롬프트 설계

### WF1: vocab-search (단어 분석)

```
당신은 TOEIC 영어 단어 분석 전문가입니다.
다음 영어 단어를 분석해주세요: "{word}"

다음 JSON 형식으로만 응답하세요:
{
  "meaning": "한국어 뜻",
  "exampleSentence": "TOEIC 스타일 예문",
  "idioms": ["관련 숙어 1", "관련 숙어 2"],
  "collocations": ["자주 쓰이는 표현 1", "자주 쓰이는 표현 2"],
  "pairings": ["짝을 이루는 단어 1", "짝을 이루는 단어 2"]
}
```

### WF2: extract-question (이미지 OCR + 문제 파싱)

**OCR 후 Chat API 프롬프트:**
```
다음은 TOEIC 문제 이미지에서 추출한 텍스트입니다:
---
{extracted_text}
---

이 텍스트를 분석하여 TOEIC 문제를 다음 JSON 형식으로 변환해주세요:
{
  "questions": [
    {
      "questionNumber": 101,
      "text": "문제 본문",
      "passage": "지문 (있을 경우)",
      "options": {"A": "선택지A", "B": "선택지B", "C": "선택지C", "D": "선택지D"},
      "part": 5
    }
  ]
}
```

### WF3: suggested-vocab (핵심 어휘 추출)

```
다음 TOEIC 문제에서 핵심 어휘 3개를 추출해주세요:

문제: {question.text}
지문: {question.passage || "없음"}
선택지: A) {options.A} B) {options.B} C) {options.C} D) {options.D}

제외할 단어: {excludeWords.join(", ")}

다음 JSON 형식으로 응답하세요:
[
  {"word": "단어1", "meaning": "뜻1", "exampleSentence": "예문1", "idioms": [], "collocations": [], "pairings": []},
  {"word": "단어2", "meaning": "뜻2", "exampleSentence": "예문2", "idioms": [], "collocations": [], "pairings": []},
  {"word": "단어3", "meaning": "뜻3", "exampleSentence": "예문3", "idioms": [], "collocations": [], "pairings": []}
]
```

### WF4: tutor (AI 튜터 대화)

시스템 프롬프트는 프론트엔드에서 전달됩니다. history를 OpenAI 형식으로 변환:

```javascript
// n8n Code 노드
const { history, question, systemInstruction } = $input.first().json;

const messages = [
  { role: "system", content: systemInstruction + `
    [필수 단계별 상호작용 지침]
    1. 현재 문제는 다음과 같습니다:
       - 질문: ${question.text}
       - 보기: A:${question.options.A}, B:${question.options.B}, C:${question.options.C}, D:${question.options.D}
       ${question.passage ? `- 지문: ${question.passage}` : ''}
  `},
  ...history.map(msg => ({
    role: msg.role,
    content: msg.content
  }))
];

return { messages };
```

### WF5: analyze-environment (환경 분석)

```
당신은 TOEIC 학습 환경 분석 전문가입니다.

다음 데이터를 바탕으로 학습자의 실전 환경 대응 능력을 분석해주세요:

## 시험 점수 데이터
- 맞은 문제 수: {scoreData.correct} / {scoreData.total}
- 정답률: {Math.round((scoreData.correct / scoreData.total) * 100)}%

## 시험 환경 설정
- 프리셋: {envData.preset}
- 잔향 강도: {envData.intensity}%
- 소음 레벨: {envData.noiseLevel}%

## 틀린 문제
{wrongAnswers.join("\n")}

한국어로 상세한 분석 리포트를 작성해주세요:
1. 인지 부하 분석 (설정된 소음이 독해/청취 속도에 미친 영향)
2. 환경 적응 제언 (이러한 소음 환경에서 집중력을 유지하는 팁)
3. 다음 학습 방향 제시
```

## 7. 에러 처리

각 워크플로우에 Error Trigger 노드를 추가하여 일관된 에러 응답을 반환하세요:

```json
{
  "error": true,
  "message": "처리 중 오류가 발생했습니다."
}
```

## 8. CORS 설정 (Self-hosted)

```
N8N_CORS_ENABLED=true
N8N_CORS_ORIGIN=http://localhost:5173,https://your-domain.com
```

## 9. 테스트

### vocab-search 테스트
```bash
curl -X POST https://your-n8n.app.n8n.cloud/webhook/vocab-search \
  -H "Content-Type: application/json" \
  -d '{"word": "implementation"}'
```

### extract-question 테스트
```bash
curl -X POST https://your-n8n.app.n8n.cloud/webhook/extract-question \
  -H "Content-Type: application/json" \
  -d '{"base64Image": "YOUR_BASE64_IMAGE_DATA"}'
```

## 10. 주의사항

1. **이미지 크기**: 프론트엔드에서 1920px 이하로 리사이즈 권장
2. **타임아웃**: 튜터 응답은 30초 이상 걸릴 수 있음 → n8n 타임아웃 60초 설정
3. **Rate Limit**: Upstage API 요청 한도 모니터링 필요
4. **JSON 파싱**: Chat API 응답에서 JSON 추출 시 마크다운 코드블록 제거 필요

## 11. 문제 해결

### JSON 파싱 오류
Chat API 응답이 ```json ... ``` 형식으로 올 경우 Code 노드에서 제거:

```javascript
let text = $input.first().json.choices[0].message.content;
text = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
return JSON.parse(text);
```

### 타임아웃 오류
HTTP Request 노드의 Timeout을 60000ms (60초)로 설정
