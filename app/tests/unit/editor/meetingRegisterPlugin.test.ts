import { describe, it, expect, afterEach } from 'vitest';
import { Editor, Extension } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TomboyListItem } from '$lib/editor/extensions/TomboyListItem.js';
import { TomboyParagraph } from '$lib/editor/extensions/TomboyParagraph.js';
import {
	createMeetingRegisterPlugin,
	meetingRegisterPluginKey,
	markLineRegistered,
	type MeetingRegisterInfo
} from '$lib/editor/meetingRegister/meetingRegisterPlugin.js';
import type { JSONContent } from '@tiptap/core';

const FIXED_NOW = new Date(2026, 7, 13); // 2026-08-13

let currentEditor: Editor | null = null;
afterEach(() => {
	currentEditor?.destroy();
	currentEditor = null;
});

function para(text: string): JSONContent {
	return { type: 'paragraph', content: text ? [{ type: 'text', text }] : [] };
}
function li(text: string): JSONContent {
	return { type: 'listItem', content: [para(text)] };
}
function scheduleDoc(lines: string[]): JSONContent {
	return {
		type: 'doc',
		content: [para('8월'), { type: 'bulletList', content: lines.map(li) }]
	};
}

function makeEditor(doc: JSONContent, onRegister: (i: MeetingRegisterInfo) => void = () => {}): Editor {
	const editor = new Editor({
		extensions: [
			StarterKit.configure({ code: false, codeBlock: false, paragraph: false, listItem: false }),
			TomboyParagraph,
			TomboyListItem,
			Extension.create({
				name: 'tomboyMeetingRegister',
				addProseMirrorPlugins() {
					return [createMeetingRegisterPlugin({ onRegister, now: () => FIXED_NOW })];
				}
			})
		],
		content: doc
	});
	currentEditor = editor;
	return editor;
}

function setActive(editor: Editor, active: boolean): void {
	editor.view.dispatch(editor.state.tr.setMeta(meetingRegisterPluginKey, { active }));
}

function widgetCount(editor: Editor, cls: string): number {
	return editor.view.dom.querySelectorAll(cls).length;
}

describe('meetingRegisterPlugin', () => {
	it('비활성 기본 — 버튼 없음', () => {
		const ed = makeEditor(scheduleDoc(['16(토) [독서] 독서모임 7시 반 카페']));
		expect(widgetCount(ed, '.tomboy-meeting-register-btn')).toBe(0);
	});

	it('활성 시 꺾쇠 있는 유효 day-line에만 버튼', () => {
		const ed = makeEditor(
			scheduleDoc([
				'16(토) [독서] 독서모임 7시 반 카페',
				'17(일) 빨래', // 꺾쇠 없음
				'[등산] day 프리픽스 없음'
			])
		);
		setActive(ed, true);
		expect(widgetCount(ed, '.tomboy-meeting-register-btn')).toBe(1);
	});

	it('월 섹션 밖(헤더 이전) 라인은 무시', () => {
		const ed = makeEditor({
			type: 'doc',
			content: [
				{ type: 'bulletList', content: [li('16(토) [독서] 모임')] },
				para('8월')
			]
		});
		setActive(ed, true);
		expect(widgetCount(ed, '.tomboy-meeting-register-btn')).toBe(0);
	});

	it('v 표식 라인은 등록됨 칩', () => {
		const ed = makeEditor(scheduleDoc(['16(토) [독서] 독서모임 v']));
		setActive(ed, true);
		expect(widgetCount(ed, '.tomboy-meeting-register-btn')).toBe(0);
		expect(widgetCount(ed, '.tomboy-meeting-done-chip')).toBe(1);
	});

	it('버튼 클릭 → onRegister 프리필 (지난 달 → 내년 연도)', () => {
		let got: MeetingRegisterInfo | null = null;
		const ed = makeEditor(
			{
				type: 'doc',
				content: [para('3월'), { type: 'bulletList', content: [li('16(월) [독서] 모임 7시')] }]
			},
			(i) => (got = i)
		);
		setActive(ed, true);
		(ed.view.dom.querySelector('.tomboy-meeting-register-btn') as HTMLButtonElement).click();
		expect(got).not.toBeNull();
		expect(got!).toMatchObject({
			year: 2027,
			month: 3,
			prefill: { groupName: '독서', day: 16, time: { h: 19, m: 0 } }
		});
	});

	it('markLineRegistered — 라인 원문 재탐색 후 끝에 v 삽입', () => {
		const ed = makeEditor(scheduleDoc(['16(토) [독서] 독서모임', '17(일) 빨래']));
		const ok = markLineRegistered(ed.view, '16(토) [독서] 독서모임');
		expect(ok).toBe(true);
		expect(ed.state.doc.textContent).toContain('16(토) [독서] 독서모임 v');
		expect(ed.state.doc.textContent).toContain('17(일) 빨래');
	});

	it('markLineRegistered — 원문 미존재 시 false, 문서 불변', () => {
		const ed = makeEditor(scheduleDoc(['16(토) [독서] 독서모임']));
		const before = ed.state.doc.textContent;
		expect(markLineRegistered(ed.view, '없는 라인')).toBe(false);
		expect(ed.state.doc.textContent).toBe(before);
	});

	it('v 삽입 후 데코 재계산 → 칩으로 전환', () => {
		const ed = makeEditor(scheduleDoc(['16(토) [독서] 독서모임']));
		setActive(ed, true);
		expect(widgetCount(ed, '.tomboy-meeting-register-btn')).toBe(1);
		markLineRegistered(ed.view, '16(토) [독서] 독서모임');
		expect(widgetCount(ed, '.tomboy-meeting-register-btn')).toBe(0);
		expect(widgetCount(ed, '.tomboy-meeting-done-chip')).toBe(1);
	});
});
