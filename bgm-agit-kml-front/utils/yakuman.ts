// 한 화료에 역만이 겹치면(예: 대삼원 + 자일색) 서버에 "대삼원,자일색" 처럼 쉼표로 이어 한 건으로 저장한다.
// 서버 정본: Yakuman.NAME_SEPARATOR / Yakuman.normalizeName
export const YAKUMAN_NAME_SEPARATOR = ',';

/** 저장된 역만 이름을 종류별로 나눈다. "대삼원,자일색" → ["대삼원", "자일색"] */
export const splitYakumanName = (name?: string | null): string[] =>
  (name ?? '')
    .split(YAKUMAN_NAME_SEPARATOR)
    .map((s) => s.trim())
    .filter(Boolean);

/** 역만 종류들을 저장 형식으로 잇는다. */
export const joinYakumanNames = (names: (string | null | undefined)[]): string =>
  Array.from(new Set(names.map((n) => (n ?? '').trim()).filter(Boolean))).join(
    YAKUMAN_NAME_SEPARATOR
  );

/** 화면 표시용. "대삼원,자일색" → "대삼원 + 자일색" */
export const formatYakumanName = (name?: string | null): string =>
  splitYakumanName(name).join(' + ');
