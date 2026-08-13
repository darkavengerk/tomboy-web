/**
 * hi-onion 톰보이 연동 API 클라이언트.
 * 계약: hi-onion docs/design/tomboy-api-contract.md — 무인증, CORS 개방.
 * base URL은 설정(appSettings.meetingApiBase)에서.
 */

export interface HiOnionGroup {
	id: string;
	name: string;
}

export interface CreateMeetingRequest {
	groupId: string;
	title: string;
	location: string;
	startsAt: Date;
}

async function readError(res: Response): Promise<string> {
	try {
		const j = (await res.json()) as { error?: string };
		if (j.error) return j.error;
	} catch {
		/* 비-JSON 응답 */
	}
	return `HTTP ${res.status}`;
}

export async function fetchGroups(base: string): Promise<HiOnionGroup[]> {
	let res: Response;
	try {
		res = await fetch(`${base}/api/tomboy/groups`);
	} catch {
		throw new Error('hi-onion 서버에 연결할 수 없어요.');
	}
	if (!res.ok) throw new Error(`그룹 목록을 불러오지 못했어요 (${await readError(res)})`);
	const j = (await res.json()) as { groups?: HiOnionGroup[] };
	return j.groups ?? [];
}

export async function createMeeting(
	base: string,
	req: CreateMeetingRequest
): Promise<{ id: string; groupName: string }> {
	let res: Response;
	try {
		res = await fetch(`${base}/api/tomboy/meetings`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				groupId: req.groupId,
				title: req.title,
				location: req.location,
				startsAt: req.startsAt.toISOString()
			})
		});
	} catch {
		throw new Error('hi-onion 서버에 연결할 수 없어요.');
	}
	if (!res.ok) throw new Error(`모임 등록에 실패했어요 (${await readError(res)})`);
	return (await res.json()) as { id: string; groupName: string };
}
