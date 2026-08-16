/**
 * 일정 노트 day-line의 "모임 등록" 버튼 플러그인.
 *
 * sendListItemPlugin과 같은 구조 — active 플래그를 meta로 토글, 활성 시
 * `[모임명]` 꺾쇠가 있는 유효한 day-line마다 widget decoration 버튼을 단다.
 * 라인 끝 `v` 표식이 있으면 비활성 "등록됨" 칩으로 바뀐다 (중복 등록 방지).
 *
 * 월/연도 해석: 문서를 위에서 아래로 훑으며 `N월` 블록(문단 또는 리스트
 * 아이템 첫 문단)을 만나면 이후 라인의 월 컨텍스트로 삼는다 —
 * parseSchedule.linearizeDoc과 같은 시맨틱. 연도는 가장 가까운 미래 발생
 * (resolveYearForMonth).
 */

import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import type { Node as PMNode } from '@tiptap/pm/model';
import {
	hasMeetingBracket,
	parseMeetingLine,
	resolveYearForMonth,
	type MeetingLinePrefill
} from '$lib/meeting/parseMeetingLine';

interface PluginState {
	active: boolean;
}

interface Meta {
	active?: boolean;
}

export const meetingRegisterPluginKey = new PluginKey<PluginState>('tomboyMeetingRegister');

export interface MeetingRegisterInfo {
	prefill: MeetingLinePrefill;
	year: number;
	month: number;
	/** 클릭 시점 라인 원문 — 성공 후 표식 삽입 시 라인 재탐색 키 */
	rawText: string;
}

export interface MeetingRegisterOptions {
	onRegister: (info: MeetingRegisterInfo) => void;
	now?: () => Date;
}

const MONTH_HEADER_RE = /^(\d+)월$/;

function firstParagraph(li: PMNode): PMNode | null {
	for (let i = 0; i < li.childCount; i++) {
		const c = li.child(i);
		if (c.type.name === 'paragraph' || c.type.name === 'heading') return c;
	}
	return null;
}

function buildDecorations(
	doc: PMNode,
	onRegister: MeetingRegisterOptions['onRegister'],
	now: Date
): DecorationSet {
	const decos: Decoration[] = [];
	let month: number | null = null;

	doc.descendants((node, pos) => {
		// 월 헤더 — 최상위 문단 형태.
		if (node.type.name === 'paragraph' || node.type.name === 'heading') {
			const m = MONTH_HEADER_RE.exec(node.textContent.trim());
			if (m) month = parseInt(m[1], 10);
			return false; // 인라인으로 내려갈 필요 없음
		}
		if (node.type.name !== 'listItem') return true;

		const para = firstParagraph(node);
		if (!para) return true;
		const text = para.textContent.trim();
		// 월 헤더 — 리스트 아이템 형태 (중첩 shape).
		const m = MONTH_HEADER_RE.exec(text);
		if (m) {
			month = parseInt(m[1], 10);
			return true;
		}
		if (month === null || !hasMeetingBracket(text)) return true;
		const y = resolveYearForMonth(month, now);
		const prefill = parseMeetingLine(text, y, month);
		if (!prefill) return true;

		const mo = month;
		decos.push(
			Decoration.widget(
				pos + 1,
				() => {
					const wrap = document.createElement('span');
					wrap.className = 'tomboy-meeting-actions';
					wrap.setAttribute('contenteditable', 'false');
					wrap.setAttribute('data-no-drag', '');
					if (prefill.registered) {
						const chip = document.createElement('span');
						chip.className = 'tomboy-meeting-done-chip';
						chip.textContent = '등록됨';
						wrap.appendChild(chip);
						return wrap;
					}
					const btn = document.createElement('button');
					btn.type = 'button';
					btn.className = 'tomboy-meeting-register-btn';
					btn.textContent = '모임 등록';
					btn.addEventListener('mousedown', (e) => {
						e.preventDefault();
						e.stopPropagation();
					});
					btn.addEventListener('click', (e) => {
						e.preventDefault();
						e.stopPropagation();
						onRegister({ prefill, year: y, month: mo, rawText: text });
					});
					wrap.appendChild(btn);
					return wrap;
				},
				{
					side: -1,
					ignoreSelection: true,
					key: `tomboy-meeting-${prefill.registered ? 'done' : 'new'}-${text}`
				}
			)
		);
		return true;
	});
	return DecorationSet.create(doc, decos);
}

export function createMeetingRegisterPlugin(options: MeetingRegisterOptions): Plugin {
	const now = options.now ?? (() => new Date());
	return new Plugin<PluginState>({
		key: meetingRegisterPluginKey,
		state: {
			init(): PluginState {
				return { active: false };
			},
			apply(tr, prev): PluginState {
				const meta = tr.getMeta(meetingRegisterPluginKey) as Meta | undefined;
				if (meta && typeof meta.active === 'boolean') {
					return { active: meta.active };
				}
				return prev;
			}
		},
		props: {
			decorations(state) {
				const s = meetingRegisterPluginKey.getState(state);
				if (!s?.active) return null;
				return buildDecorations(state.doc, options.onRegister, now());
			},
			attributes(state): Record<string, string> {
				const s = meetingRegisterPluginKey.getState(state);
				return s?.active ? { class: 'tomboy-meeting-active' } : {};
			}
		}
	});
}

/**
 * 등록 성공 후 해당 라인 끝에 ` v` 표식 삽입.
 * 모달이 떠 있는 동안 문서 위치가 밀릴 수 있어 pos 대신 라인 원문으로
 * 재탐색한다. 같은 원문 라인이 여럿이면 첫 번째만 표식.
 * @returns 삽입 성공 여부
 */
export function markLineRegistered(view: EditorView, rawText: string): boolean {
	const target = rawText.trim();
	let found: { end: number } | null = null;
	view.state.doc.descendants((node, pos) => {
		if (found) return false;
		if (node.type.name !== 'listItem') return true;
		const para = firstParagraph(node);
		if (!para) return true;
		if (para.textContent.trim() !== target) return true;
		// 첫 문단 콘텐츠 끝 위치: li 시작(pos)+1 = para 시작, +1 = para 콘텐츠, + content size
		found = { end: pos + 2 + para.content.size };
		return false;
	});
	if (!found) return false;
	const tr = view.state.tr.insertText(' v', (found as { end: number }).end);
	view.dispatch(tr);
	return true;
}
