// 공식 Swagger Model의 description. 근거와 보완 출처는 API.md를 참고하세요.
export const MOLIT_FIELD_LABELS = Object.freeze({
  "sggCd": {
    "label": "지역코드",
    "source": "15126469"
  },
  "umdNm": {
    "label": "법정동",
    "source": "15126469"
  },
  "aptNm": {
    "label": "단지명",
    "source": "15126469"
  },
  "jibun": {
    "label": "지번",
    "source": "15126469"
  },
  "excluUseAr": {
    "label": "전용면적",
    "source": "15126469"
  },
  "dealYear": {
    "label": "계약년도",
    "source": "15126469"
  },
  "dealMonth": {
    "label": "계약월",
    "source": "15126469"
  },
  "dealDay": {
    "label": "계약일",
    "source": "15126469"
  },
  "dealAmount": {
    "label": "거래금액(만원)",
    "source": "15126469"
  },
  "floor": {
    "label": "층",
    "source": "15126469"
  },
  "buildYear": {
    "label": "건축년도",
    "source": "15126469"
  },
  "cdealType": {
    "label": "해제여부",
    "source": "15126469"
  },
  "cdealDay": {
    "label": "해제사유발생일",
    "source": "15126469"
  },
  "dealingGbn": {
    "label": "거래유형(중개 및 직거래 여부)",
    "source": "15126469"
  },
  "estateAgentSggNm": {
    "label": "중개사소재지(시군구 단위)",
    "source": "15126469"
  },
  "rgstDate": {
    "label": "등기일자",
    "source": "15126469"
  },
  "aptDong": {
    "label": "아파트 동명",
    "source": "15126469"
  },
  "slerGbn": {
    "label": "거래주체정보_매도자(개인/법인/공공기관/기타)",
    "source": "15126469"
  },
  "buyerGbn": {
    "label": "거래주체정보_매수자(개인/법인/공공기관/기타)",
    "source": "15126469"
  },
  "landLeaseholdGbn": {
    "label": "토지임대부 아파트 여부",
    "source": "15126469"
  },
  "umdCd": {
    "label": "법정동읍면동코드",
    "source": "15126468"
  },
  "landCd": {
    "label": "법정동지번코드",
    "source": "15126468"
  },
  "bonbun": {
    "label": "법정동본번코드",
    "source": "15126468"
  },
  "bubun": {
    "label": "법정동부번코드",
    "source": "15126468"
  },
  "roadNm": {
    "label": "도로명",
    "source": "15126468"
  },
  "roadNmSggCd": {
    "label": "도로명시군구코드",
    "source": "15126468"
  },
  "roadNmCd": {
    "label": "도로명코드",
    "source": "15126468"
  },
  "roadNmSeq": {
    "label": "도로명일련번호코드",
    "source": "15126468"
  },
  "roadNmbCd": {
    "label": "도로명지상지하코드",
    "source": "15126468"
  },
  "roadNmBonbun": {
    "label": "도로명건물본번호코드",
    "source": "15126468"
  },
  "roadNmBubun": {
    "label": "도로명건물부번호코드",
    "source": "15126468"
  },
  "aptSeq": {
    "label": "단지 일련번호",
    "source": "15126468"
  }
});

export function molitFieldLabel(key) {
  // 중첩 경로·속성은 같은 이름의 거래 필드라고 추정하지 않습니다.
  if (typeof key !== 'string' || key.includes('/') || key.startsWith('@')) return '추가 항목';
  const name = key.split(':').at(-1);
  return Object.hasOwn(MOLIT_FIELD_LABELS, name) ? MOLIT_FIELD_LABELS[name].label : '추가 항목';
}
