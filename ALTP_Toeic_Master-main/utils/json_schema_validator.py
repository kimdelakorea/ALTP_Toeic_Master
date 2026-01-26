"""
AI 모델 JSON 출력 스키마 검증 및 재시도 로직
==============================================
이 모듈은 AI 모델이 출력하는 JSON의 형식을 검증하고,
잘못된 형식이나 할루시네이션을 감지하여 재시도를 요청합니다.
"""

import json
import re
from typing import Any, Callable, Dict, List, Optional, Type, Union
from dataclasses import dataclass, field
from enum import Enum
import time


class ValidationErrorType(Enum):
    """검증 오류 유형"""
    MISSING_KEY = "missing_key"           # 필수 키 누락
    WRONG_TYPE = "wrong_type"             # 데이터 타입 불일치
    INVALID_VALUE = "invalid_value"       # 유효하지 않은 값
    PARSE_ERROR = "parse_error"           # JSON 파싱 오류
    EMPTY_RESPONSE = "empty_response"     # 빈 응답
    HALLUCINATION = "hallucination"       # 할루시네이션 감지


@dataclass
class ValidationError:
    """검증 오류 정보"""
    error_type: ValidationErrorType
    field_name: Optional[str]
    expected: Optional[str]
    received: Optional[str]
    message: str


@dataclass
class ValidationResult:
    """검증 결과"""
    is_valid: bool
    data: Optional[Dict[str, Any]] = None
    errors: List[ValidationError] = field(default_factory=list)
    
    def add_error(self, error: ValidationError):
        self.errors.append(error)
        self.is_valid = False


@dataclass
class FieldSchema:
    """필드 스키마 정의"""
    name: str
    field_type: Type
    required: bool = True
    allowed_values: Optional[List[Any]] = None  # enum 형태의 허용 값
    min_value: Optional[Union[int, float]] = None
    max_value: Optional[Union[int, float]] = None
    min_length: Optional[int] = None
    max_length: Optional[int] = None
    pattern: Optional[str] = None  # 정규표현식 패턴
    nested_schema: Optional[List['FieldSchema']] = None  # 중첩 객체용
    item_schema: Optional['FieldSchema'] = None  # 배열 아이템용


class JSONSchemaValidator:
    """JSON 스키마 검증기"""
    
    def __init__(self, schema: List[FieldSchema]):
        self.schema = schema
    
    def validate(self, data: Any) -> ValidationResult:
        """데이터 검증 수행"""
        result = ValidationResult(is_valid=True, data=data)
        
        if data is None:
            result.add_error(ValidationError(
                error_type=ValidationErrorType.EMPTY_RESPONSE,
                field_name=None,
                expected="valid JSON object",
                received="None",
                message="응답이 비어있습니다."
            ))
            return result
        
        if not isinstance(data, dict):
            result.add_error(ValidationError(
                error_type=ValidationErrorType.WRONG_TYPE,
                field_name="root",
                expected="object",
                received=type(data).__name__,
                message="최상위 데이터가 객체 형태가 아닙니다."
            ))
            return result
        
        self._validate_fields(data, self.schema, result, "")
        return result
    
    def _validate_fields(
        self, 
        data: Dict[str, Any], 
        schema: List[FieldSchema], 
        result: ValidationResult,
        path_prefix: str
    ):
        """필드별 검증"""
        for field_schema in schema:
            field_path = f"{path_prefix}.{field_schema.name}" if path_prefix else field_schema.name
            
            # 필수 필드 존재 확인
            if field_schema.name not in data:
                if field_schema.required:
                    result.add_error(ValidationError(
                        error_type=ValidationErrorType.MISSING_KEY,
                        field_name=field_path,
                        expected=field_schema.field_type.__name__,
                        received=None,
                        message=f"필수 필드 '{field_path}'가 누락되었습니다."
                    ))
                continue
            
            value = data[field_schema.name]
            
            # 타입 검증
            if not self._check_type(value, field_schema.field_type):
                result.add_error(ValidationError(
                    error_type=ValidationErrorType.WRONG_TYPE,
                    field_name=field_path,
                    expected=field_schema.field_type.__name__,
                    received=type(value).__name__,
                    message=f"필드 '{field_path}'의 타입이 일치하지 않습니다. "
                            f"예상: {field_schema.field_type.__name__}, 실제: {type(value).__name__}"
                ))
                continue
            
            # 허용 값 검증 (enum)
            if field_schema.allowed_values and value not in field_schema.allowed_values:
                result.add_error(ValidationError(
                    error_type=ValidationErrorType.INVALID_VALUE,
                    field_name=field_path,
                    expected=str(field_schema.allowed_values),
                    received=str(value),
                    message=f"필드 '{field_path}'의 값이 허용되지 않습니다. "
                            f"허용 값: {field_schema.allowed_values}"
                ))
            
            # 숫자 범위 검증
            if isinstance(value, (int, float)):
                if field_schema.min_value is not None and value < field_schema.min_value:
                    result.add_error(ValidationError(
                        error_type=ValidationErrorType.INVALID_VALUE,
                        field_name=field_path,
                        expected=f">= {field_schema.min_value}",
                        received=str(value),
                        message=f"필드 '{field_path}'의 값이 최소값보다 작습니다."
                    ))
                if field_schema.max_value is not None and value > field_schema.max_value:
                    result.add_error(ValidationError(
                        error_type=ValidationErrorType.INVALID_VALUE,
                        field_name=field_path,
                        expected=f"<= {field_schema.max_value}",
                        received=str(value),
                        message=f"필드 '{field_path}'의 값이 최대값을 초과합니다."
                    ))
            
            # 문자열 길이 검증
            if isinstance(value, str):
                if field_schema.min_length is not None and len(value) < field_schema.min_length:
                    result.add_error(ValidationError(
                        error_type=ValidationErrorType.INVALID_VALUE,
                        field_name=field_path,
                        expected=f"length >= {field_schema.min_length}",
                        received=str(len(value)),
                        message=f"필드 '{field_path}'의 길이가 너무 짧습니다."
                    ))
                if field_schema.max_length is not None and len(value) > field_schema.max_length:
                    result.add_error(ValidationError(
                        error_type=ValidationErrorType.INVALID_VALUE,
                        field_name=field_path,
                        expected=f"length <= {field_schema.max_length}",
                        received=str(len(value)),
                        message=f"필드 '{field_path}'의 길이가 너무 깁니다."
                    ))
                
                # 정규표현식 패턴 검증
                if field_schema.pattern:
                    if not re.match(field_schema.pattern, value):
                        result.add_error(ValidationError(
                            error_type=ValidationErrorType.INVALID_VALUE,
                            field_name=field_path,
                            expected=f"pattern: {field_schema.pattern}",
                            received=value,
                            message=f"필드 '{field_path}'가 패턴과 일치하지 않습니다."
                        ))
            
            # 중첩 객체 검증
            if field_schema.nested_schema and isinstance(value, dict):
                self._validate_fields(value, field_schema.nested_schema, result, field_path)
            
            # 배열 아이템 검증
            if field_schema.item_schema and isinstance(value, list):
                for i, item in enumerate(value):
                    item_path = f"{field_path}[{i}]"
                    if isinstance(item, dict) and field_schema.item_schema.nested_schema:
                        self._validate_fields(
                            item, 
                            field_schema.item_schema.nested_schema, 
                            result, 
                            item_path
                        )
                    elif not self._check_type(item, field_schema.item_schema.field_type):
                        result.add_error(ValidationError(
                            error_type=ValidationErrorType.WRONG_TYPE,
                            field_name=item_path,
                            expected=field_schema.item_schema.field_type.__name__,
                            received=type(item).__name__,
                            message=f"배열 아이템 '{item_path}'의 타입이 일치하지 않습니다."
                        ))
    
    def _check_type(self, value: Any, expected_type: Type) -> bool:
        """타입 검증 (bool은 int의 서브클래스이므로 특별 처리)"""
        if expected_type == bool:
            return isinstance(value, bool)
        if expected_type == int:
            return isinstance(value, int) and not isinstance(value, bool)
        return isinstance(value, expected_type)


class HallucinationDetector:
    """할루시네이션 감지기"""
    
    def __init__(self):
        # 의심스러운 패턴들
        self.suspicious_patterns = [
            r"I don't know",
            r"I'm not sure",
            r"as an AI",
            r"I cannot",
            r"확실하지 않",
            r"알 수 없",
            r"모르겠",
        ]
        
        # 비정상적으로 반복되는 패턴 감지
        self.repetition_threshold = 3
    
    def detect(self, data: Dict[str, Any]) -> List[ValidationError]:
        """할루시네이션 감지"""
        errors = []
        self._check_suspicious_patterns(data, errors, "")
        self._check_repetition(data, errors, "")
        return errors
    
    def _check_suspicious_patterns(
        self, 
        data: Any, 
        errors: List[ValidationError], 
        path: str
    ):
        """의심스러운 패턴 검사"""
        if isinstance(data, str):
            for pattern in self.suspicious_patterns:
                if re.search(pattern, data, re.IGNORECASE):
                    errors.append(ValidationError(
                        error_type=ValidationErrorType.HALLUCINATION,
                        field_name=path,
                        expected="valid content",
                        received=data[:100],
                        message=f"의심스러운 AI 응답 패턴이 감지되었습니다: '{pattern}'"
                    ))
                    break
        elif isinstance(data, dict):
            for key, value in data.items():
                new_path = f"{path}.{key}" if path else key
                self._check_suspicious_patterns(value, errors, new_path)
        elif isinstance(data, list):
            for i, item in enumerate(data):
                self._check_suspicious_patterns(item, errors, f"{path}[{i}]")
    
    def _check_repetition(
        self, 
        data: Any, 
        errors: List[ValidationError], 
        path: str
    ):
        """비정상적 반복 검사"""
        if isinstance(data, str):
            # 단어 반복 감지
            words = data.split()
            if len(words) >= 10:
                for i in range(len(words) - self.repetition_threshold):
                    window = words[i:i + self.repetition_threshold]
                    if len(set(window)) == 1:
                        errors.append(ValidationError(
                            error_type=ValidationErrorType.HALLUCINATION,
                            field_name=path,
                            expected="varied content",
                            received=data[:100],
                            message=f"비정상적인 단어 반복이 감지되었습니다."
                        ))
                        return


def parse_json_safely(response: str) -> tuple[Optional[Dict[str, Any]], Optional[ValidationError]]:
    """
    AI 응답에서 JSON을 안전하게 파싱
    마크다운 코드블록, 불필요한 텍스트 등을 처리
    """
    if not response or not response.strip():
        return None, ValidationError(
            error_type=ValidationErrorType.EMPTY_RESPONSE,
            field_name=None,
            expected="JSON string",
            received="empty string",
            message="응답이 비어있습니다."
        )
    
    # 마크다운 코드블록 제거
    json_match = re.search(r'```(?:json)?\s*([\s\S]*?)\s*```', response)
    if json_match:
        response = json_match.group(1)
    
    # JSON 객체/배열 추출 시도
    json_patterns = [
        r'\{[\s\S]*\}',  # 객체
        r'\[[\s\S]*\]',  # 배열
    ]
    
    for pattern in json_patterns:
        match = re.search(pattern, response)
        if match:
            try:
                data = json.loads(match.group())
                return data, None
            except json.JSONDecodeError:
                continue
    
    # 직접 파싱 시도
    try:
        data = json.loads(response.strip())
        return data, None
    except json.JSONDecodeError as e:
        return None, ValidationError(
            error_type=ValidationErrorType.PARSE_ERROR,
            field_name=None,
            expected="valid JSON",
            received=response[:200] if len(response) > 200 else response,
            message=f"JSON 파싱 오류: {str(e)}"
        )


class AIResponseValidator:
    """
    AI 응답 검증 및 재시도 관리자
    스키마 검증 + 할루시네이션 감지 + 자동 재시도
    """
    
    def __init__(
        self,
        schema: List[FieldSchema],
        max_retries: int = 3,
        retry_delay: float = 1.0,
        enable_hallucination_detection: bool = True
    ):
        self.schema_validator = JSONSchemaValidator(schema)
        self.hallucination_detector = HallucinationDetector() if enable_hallucination_detection else None
        self.max_retries = max_retries
        self.retry_delay = retry_delay
    
    def validate_and_retry(
        self,
        ai_call_func: Callable[[], str],
        on_retry: Optional[Callable[[int, List[ValidationError]], None]] = None
    ) -> tuple[bool, Optional[Dict[str, Any]], List[ValidationError]]:
        """
        AI 호출 및 검증, 필요시 재시도
        
        Args:
            ai_call_func: AI를 호출하여 응답을 반환하는 함수
            on_retry: 재시도 시 호출되는 콜백 (재시도 횟수, 오류 목록)
        
        Returns:
            (성공 여부, 검증된 데이터, 오류 목록)
        """
        all_errors: List[ValidationError] = []
        
        for attempt in range(self.max_retries):
            # AI 호출
            try:
                response = ai_call_func()
            except Exception as e:
                all_errors.append(ValidationError(
                    error_type=ValidationErrorType.PARSE_ERROR,
                    field_name=None,
                    expected="API response",
                    received=str(e),
                    message=f"API 호출 오류: {str(e)}"
                ))
                if attempt < self.max_retries - 1:
                    time.sleep(self.retry_delay)
                    if on_retry:
                        on_retry(attempt + 1, all_errors)
                continue
            
            # JSON 파싱
            data, parse_error = parse_json_safely(response)
            if parse_error:
                all_errors.append(parse_error)
                if attempt < self.max_retries - 1:
                    time.sleep(self.retry_delay)
                    if on_retry:
                        on_retry(attempt + 1, all_errors)
                continue
            
            # 스키마 검증
            validation_result = self.schema_validator.validate(data)
            
            # 할루시네이션 감지
            if self.hallucination_detector and validation_result.is_valid:
                hallucination_errors = self.hallucination_detector.detect(data)
                for error in hallucination_errors:
                    validation_result.add_error(error)
            
            if validation_result.is_valid:
                return True, data, []
            
            all_errors.extend(validation_result.errors)
            
            if attempt < self.max_retries - 1:
                time.sleep(self.retry_delay)
                if on_retry:
                    on_retry(attempt + 1, all_errors)
        
        return False, None, all_errors
    
    def validate_once(self, response: str) -> ValidationResult:
        """단일 응답 검증 (재시도 없음)"""
        data, parse_error = parse_json_safely(response)
        
        if parse_error:
            result = ValidationResult(is_valid=False)
            result.add_error(parse_error)
            return result
        
        result = self.schema_validator.validate(data)
        
        if self.hallucination_detector and result.is_valid:
            hallucination_errors = self.hallucination_detector.detect(data)
            for error in hallucination_errors:
                result.add_error(error)
        
        return result


# ============================================================
# 사용 예시: 토익 학습 앱을 위한 스키마 정의
# ============================================================

def create_toeic_question_schema() -> List[FieldSchema]:
    """토익 문제 생성 결과에 대한 스키마"""
    return [
        FieldSchema(
            name="question",
            field_type=str,
            required=True,
            min_length=10,
            max_length=1000
        ),
        FieldSchema(
            name="options",
            field_type=list,
            required=True,
            item_schema=FieldSchema(
                name="option",
                field_type=str,
                min_length=1
            )
        ),
        FieldSchema(
            name="correct_answer",
            field_type=str,
            required=True,
            allowed_values=["A", "B", "C", "D"]
        ),
        FieldSchema(
            name="explanation",
            field_type=str,
            required=True,
            min_length=20
        ),
        FieldSchema(
            name="difficulty",
            field_type=str,
            required=True,
            allowed_values=["easy", "medium", "hard"]
        ),
        FieldSchema(
            name="category",
            field_type=str,
            required=True,
            allowed_values=["grammar", "vocabulary", "reading", "listening"]
        )
    ]


def create_vocabulary_analysis_schema() -> List[FieldSchema]:
    """어휘 분석 결과에 대한 스키마"""
    return [
        FieldSchema(
            name="word",
            field_type=str,
            required=True,
            min_length=1
        ),
        FieldSchema(
            name="pronunciation",
            field_type=str,
            required=True
        ),
        FieldSchema(
            name="part_of_speech",
            field_type=str,
            required=True,
            allowed_values=["noun", "verb", "adjective", "adverb", "preposition", "conjunction", "interjection", "pronoun"]
        ),
        FieldSchema(
            name="definitions",
            field_type=list,
            required=True,
            item_schema=FieldSchema(
                name="definition",
                field_type=dict,
                nested_schema=[
                    FieldSchema(name="meaning", field_type=str, required=True),
                    FieldSchema(name="example", field_type=str, required=True)
                ]
            )
        ),
        FieldSchema(
            name="synonyms",
            field_type=list,
            required=False,
            item_schema=FieldSchema(name="synonym", field_type=str)
        ),
        FieldSchema(
            name="toeic_frequency",
            field_type=str,
            required=True,
            allowed_values=["high", "medium", "low"]
        )
    ]


# ============================================================
# 실행 예시
# ============================================================

if __name__ == "__main__":
    # 1. 스키마 생성
    schema = create_toeic_question_schema()
    
    # 2. 검증기 생성
    validator = AIResponseValidator(
        schema=schema,
        max_retries=3,
        retry_delay=1.0,
        enable_hallucination_detection=True
    )
    
    # 3. 테스트: 올바른 응답
    valid_response = '''
    ```json
    {
        "question": "The company's profits _____ significantly over the past quarter.",
        "options": ["A) have increased", "B) has increased", "C) increasing", "D) increase"],
        "correct_answer": "A",
        "explanation": "주어 'The company's profits'가 복수이므로 복수 동사 'have increased'가 올바릅니다.",
        "difficulty": "medium",
        "category": "grammar"
    }
    ```
    '''
    
    result = validator.validate_once(valid_response)
    print("=== 올바른 응답 테스트 ===")
    print(f"검증 성공: {result.is_valid}")
    print(f"데이터: {result.data}")
    print()
    
    # 4. 테스트: 잘못된 응답 (필수 필드 누락)
    invalid_response = '''
    {
        "question": "Test question",
        "options": ["A", "B", "C", "D"],
        "correct_answer": "A"
    }
    '''
    
    result = validator.validate_once(invalid_response)
    print("=== 필수 필드 누락 테스트 ===")
    print(f"검증 성공: {result.is_valid}")
    for error in result.errors:
        print(f"  - [{error.error_type.value}] {error.message}")
    print()
    
    # 5. 테스트: 잘못된 타입
    wrong_type_response = '''
    {
        "question": "Test question for type check",
        "options": "should be array",
        "correct_answer": "A",
        "explanation": "This is an explanation",
        "difficulty": "medium",
        "category": "grammar"
    }
    '''
    
    result = validator.validate_once(wrong_type_response)
    print("=== 잘못된 타입 테스트 ===")
    print(f"검증 성공: {result.is_valid}")
    for error in result.errors:
        print(f"  - [{error.error_type.value}] {error.message}")
    print()
    
    # 6. 테스트: 할루시네이션 감지
    hallucination_response = '''
    {
        "question": "I'm not sure about this question as an AI, but here it is.",
        "options": ["A", "B", "C", "D"],
        "correct_answer": "A",
        "explanation": "I don't know the exact explanation for this.",
        "difficulty": "medium",
        "category": "grammar"
    }
    '''
    
    result = validator.validate_once(hallucination_response)
    print("=== 할루시네이션 감지 테스트 ===")
    print(f"검증 성공: {result.is_valid}")
    for error in result.errors:
        print(f"  - [{error.error_type.value}] {error.message}")
