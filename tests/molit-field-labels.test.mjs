import test from 'node:test';
import assert from 'node:assert/strict';
import { MOLIT_FIELD_LABELS, molitFieldLabel } from '../lib/shared/molit-fields.mjs';

test('Swagger의 법정동·아파트 동명을 구분하고 금액 단위와 출처를 유지한다', () => {
  assert.equal(molitFieldLabel('umdNm'), '법정동');
  assert.equal(molitFieldLabel('aptDong'), '아파트 동명');
  assert.equal(molitFieldLabel('dealAmount'), '거래금액(만원)');
  assert.equal(MOLIT_FIELD_LABELS.aptNm.source, '15126469');
  assert.equal(molitFieldLabel('aptSeq'), '단지 일련번호');
  assert.equal(MOLIT_FIELD_LABELS.aptSeq.source, '15126468');
});

test('추가 필드·속성·중첩은 추정하지 않으며 XML 네임스페이스의 원래 필드는 찾는다', () => {
  assert.equal(molitFieldLabel('m:aptNm'), '단지명');
  for (const key of ['addedFutureField', '@unit', 'nested/aptNm', 'constructor', '__proto__', 'name', 'price']) assert.equal(molitFieldLabel(key), '추가 항목');
});
