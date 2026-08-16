import { describe, it, expect } from 'vitest';
import {
	hasMeetingBracket,
	isRegisteredLine,
	parseMeetingLine,
	prefillStartsAt,
	resolveYearForMonth
} from '$lib/meeting/parseMeetingLine';

describe('hasMeetingBracket', () => {
	it('꺾쇠 유무', () => {
		expect(hasMeetingBracket('16(토) [독서] 독서모임')).toBe(true);
		expect(hasMeetingBracket('16(토) 빨래')).toBe(false);
		expect(hasMeetingBracket('16(토) [] 빈꺾쇠')).toBe(false);
	});
});

describe('isRegisteredLine', () => {
	it('라인 끝 v 표식', () => {
		expect(isRegisteredLine('16(토) [독서] 독서모임 v')).toBe(true);
		expect(isRegisteredLine('16(토) [독서] 독서모임')).toBe(false);
		// 단어 끝 v는 표식 아님 (공백 구분 필요)
		expect(isRegisteredLine('16(토) [독서] tv')).toBe(false);
	});
});

describe('parseMeetingLine', () => {
	it('풀 라인: 그룹·제목·장소·시간', () => {
		const p = parseMeetingLine('16(토) [독서] 독서모임 7시 반 어니언카페', 2026, 8);
		expect(p).toMatchObject({
			groupName: '독서',
			title: '독서모임',
			location: '어니언카페',
			day: 16,
			time: { h: 19, m: 30 },
			registered: false
		});
	});

	it('장소 없음 → title만', () => {
		const p = parseMeetingLine('16(토) [독서] 독서모임 7시', 2026, 8);
		expect(p).toMatchObject({ title: '독서모임', location: '' });
	});

	it('시간 없음 → time null', () => {
		const p = parseMeetingLine('16(토) [독서] 독서모임', 2026, 8);
		expect(p?.time).toBeNull();
	});

	it('등록 표식 v 제거 후 파싱', () => {
		const p = parseMeetingLine('16(토) [독서] 독서모임 7시 반 어니언카페 v', 2026, 8);
		expect(p).toMatchObject({ registered: true, location: '어니언카페', title: '독서모임' });
	});

	it('꺾쇠 없으면 null', () => {
		expect(parseMeetingLine('16(토) 빨래', 2026, 8)).toBeNull();
	});

	it('day 프리픽스 없으면 null', () => {
		expect(parseMeetingLine('[독서] 독서모임', 2026, 8)).toBeNull();
	});

	it('무효 날짜(2월 30일) null', () => {
		expect(parseMeetingLine('30(월) [독서] 모임', 2026, 2)).toBeNull();
	});

	it('그룹명 trim', () => {
		const p = parseMeetingLine('16(토) [ 독서 ] 모임', 2026, 8);
		expect(p?.groupName).toBe('독서');
	});

	it('제목 여러 어절 + 장소', () => {
		const p = parseMeetingLine('16(토) [등산] 가을 정기 산행 북한산', 2026, 8);
		expect(p).toMatchObject({ title: '가을 정기 산행', location: '북한산' });
	});
});

describe('resolveYearForMonth', () => {
	const now = new Date(2026, 7, 13); // 2026-08-13
	it('현재/미래 월 → 올해', () => {
		expect(resolveYearForMonth(8, now)).toBe(2026);
		expect(resolveYearForMonth(12, now)).toBe(2026);
	});
	it('지난 월 → 내년', () => {
		expect(resolveYearForMonth(3, now)).toBe(2027);
	});
});

describe('prefillStartsAt', () => {
	it('시간 있으면 로컬 Date', () => {
		const p = parseMeetingLine('16(토) [독서] 모임 7시 반', 2026, 8)!;
		const d = prefillStartsAt(p, 2026, 8)!;
		expect([d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()])
			.toEqual([2026, 8, 16, 19, 30]);
	});
	it('시간 없으면 null', () => {
		const p = parseMeetingLine('16(토) [독서] 모임', 2026, 8)!;
		expect(prefillStartsAt(p, 2026, 8)).toBeNull();
	});
});
