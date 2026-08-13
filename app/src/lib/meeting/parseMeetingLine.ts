/**
 * 일정 노트 day-line → hi-onion 모임 등록 프리필 파서.
 *
 * `16(토) [독서] 독서모임 7시 반 어니언카페` 같은 라인에서
 * `[모임명]`(그룹), 시간, 나머지 텍스트(제목/장소 추정)를 뽑는다.
 * 파싱 실패 필드는 null/빈값 — 폼에서 사용자가 채운다.
 *
 * 등록 성공 표식: 라인 끝의 ` v` (docs/design/tomboy-api-contract.md 사용 규약).
 */

import { parseDayLine, type ParsedTime } from '$lib/schedule/parseSchedule';

export interface MeetingLinePrefill {
	/** `[...]` 안의 그룹 이름 (hi-onion 그룹명과 정확 일치 매칭용) */
	groupName: string;
	/** 그룹·시간 제거 후 남은 텍스트 앞부분 — 제목 추정 */
	title: string;
	/** 남은 텍스트가 2어절 이상일 때 마지막 어절 — 장소 추정 */
	location: string;
	day: number;
	time: ParsedTime | null;
	/** 라인 끝 `v` 표식 — 이미 등록됨 */
	registered: boolean;
}

const BRACKET_RE = /\[([^\]]+)\]/;
const REGISTERED_RE = /(?:^|\s)v$/;

/** 라인에 `[...]`가 있어 모임 등록 후보인지 (빠른 게이트, 유효성은 parseMeetingLine이 판단) */
export function hasMeetingBracket(text: string): boolean {
	return BRACKET_RE.test(text);
}

export function isRegisteredLine(text: string): boolean {
	return REGISTERED_RE.test(text.trim());
}

export function parseMeetingLine(
	text: string,
	year: number,
	month: number
): MeetingLinePrefill | null {
	const bracket = BRACKET_RE.exec(text);
	if (!bracket) return null;
	const registered = isRegisteredLine(text);
	// 표식 제거 후 파싱 — 표식이 label에 섞이지 않게.
	const cleaned = registered ? text.trim().replace(/\s*v$/, '') : text;
	const parsed = parseDayLine(cleaned, year, month);
	if (!parsed) return null;

	// label = 시간 제거·공백 정리된 나머지. 여기서 [그룹] 제거 후 제목/장소 추정.
	const rest = parsed.label.replace(BRACKET_RE, ' ').replace(/\s+/g, ' ').trim();
	const words = rest.length > 0 ? rest.split(' ') : [];
	let title = rest;
	let location = '';
	if (words.length >= 2) {
		location = words[words.length - 1];
		title = words.slice(0, -1).join(' ');
	}
	return {
		groupName: bracket[1].trim(),
		title,
		location,
		day: parsed.day,
		time: parsed.time,
		registered
	};
}

/**
 * 월 섹션(N월)의 연도 해석 — 가장 가까운 미래 발생.
 * 8월에 "3월" 섹션이면 내년 3월. (일정 파서의 현재+다음달 제한과 달리
 * 모임 등록은 아무 월 섹션에서나 가능해야 하므로 자체 규칙을 가진다.)
 */
export function resolveYearForMonth(month: number, now: Date): number {
	return month >= now.getMonth() + 1 ? now.getFullYear() : now.getFullYear() + 1;
}

/** 프리필 + 월/연도 → Date. 시간 없으면 null (폼에서 사용자가 채움). */
export function prefillStartsAt(
	p: MeetingLinePrefill,
	year: number,
	month: number
): Date | null {
	if (!p.time) return null;
	return new Date(year, month - 1, p.day, p.time.h, p.time.m);
}
