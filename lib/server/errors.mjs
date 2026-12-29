const ERRORS = {
  TRADE_NOT_FOUND: [404, '선택한 거래를 찾을 수 없습니다. 목록을 다시 조회해 주세요.'],
  INVALID_QUERY: [400, '지역·기준월·조회 기간을 확인해 주세요. 허용되지 않은 조회 조건은 사용할 수 없습니다.'],
  INVALID_PERIOD: [400, '조회 기간은 2006년 1월부터 현재월 사이로 선택해 주세요.'],
  NOT_CONFIGURED: [503, '데이터 연결을 점검하고 있습니다. 잠시 후 다시 조회해 주세요.'],
  UPSTREAM_FAILED: [502, '공공데이터 조회에 실패했습니다. 잠시 후 다시 조회해 주세요.'],
  UPSTREAM_AUTH_FAILED: [503, '공공데이터 인증키 또는 활용 승인 설정을 확인해야 합니다. 운영자에게 문의해 주세요.'],
  UPSTREAM_PARAMETER_ERROR: [400, '공공데이터 조회 조건이 올바르지 않습니다. 지역코드·기준월·조회 기간을 확인해 주세요.'],
  UPSTREAM_EMPTY_RESPONSE: [502, '공공데이터 서버에서 빈 응답을 받았습니다. 잠시 후 다시 조회해 주세요.'],
  UPSTREAM_LIMIT_REACHED: [429, '공공데이터 호출 한도에 도달했습니다. 한도가 재개된 뒤 다시 조회해 주세요.'],
  UPSTREAM_TIMEOUT: [504, '공공데이터 서버 응답 시간이 초과되었습니다. 잠시 후 다시 조회해 주세요.'],
  UPSTREAM_NETWORK: [502, '공공데이터 서버에 연결하지 못했습니다. 잠시 후 다시 조회해 주세요.'],
  UPSTREAM_INVALID_RESPONSE: [502, '공공데이터 서버의 응답 형식을 확인하지 못했습니다. 잠시 후 다시 조회해 주세요.'],
  UPSTREAM_INCOMPLETE: [502, '거래 자료를 모두 받지 못했습니다. 다시 조회해 주세요.'],
  BUSY: [429, '조회 요청이 많습니다. 잠시 후 다시 시도해 주세요.'],
};

export class AppError extends Error {
  constructor(code) {
    const safeCode = typeof code === 'string' && Object.hasOwn(ERRORS, code) ? code : 'UPSTREAM_FAILED';
    const [status, message] = ERRORS[safeCode];
    super(message); this.code = safeCode; this.status = status;
  }
}

export function errorResponse(error) {
  // Next.js의 서로 다른 서버 번들에서는 같은 오류 클래스의 instanceof가 다를 수 있습니다.
  // 코드만 허용 목록으로 매핑하고 원본 message/status는 응답에 사용하지 않습니다.
  const safe = new AppError(error?.code);
  return Response.json({ error: safe.message, code: safe.code }, { status: safe.status, headers: { 'Cache-Control': 'no-store', ...(safe.code === 'BUSY' ? { 'Retry-After': '10' } : {}) } });
}
