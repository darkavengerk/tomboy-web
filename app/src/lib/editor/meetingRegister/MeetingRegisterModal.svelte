<script lang="ts">
	import { onMount } from 'svelte';
	import { portal } from '$lib/utils/portal.js';
	import { getMeetingApiBase } from '$lib/storage/appSettings.js';
	import { fetchGroups, createMeeting, type HiOnionGroup } from '$lib/meeting/hiOnionClient.js';
	import type { MeetingRegisterInfo } from './meetingRegisterPlugin.js';

	interface Props {
		info: MeetingRegisterInfo;
		/** 등록 성공 — 호스트가 라인에 v 표식을 삽입한다 */
		onsuccess: () => void;
		onclose: () => void;
	}

	let { info, onsuccess, onclose }: Props = $props();

	const pad = (n: number) => String(n).padStart(2, '0');

	let groups = $state<HiOnionGroup[]>([]);
	let groupId = $state('');
	let title = $state(info.prefill.title);
	let location = $state(info.prefill.location);
	let dateStr = $state(`${info.year}-${pad(info.month)}-${pad(info.prefill.day)}`);
	let timeStr = $state(info.prefill.time ? `${pad(info.prefill.time.h)}:${pad(info.prefill.time.m)}` : '');
	let loading = $state(true);
	let sending = $state(false);
	let errorText = $state('');

	const canSubmit = $derived(
		!loading && !sending && groupId !== '' && title.trim() !== '' && dateStr !== '' && timeStr !== ''
	);

	onMount(async () => {
		try {
			const base = await getMeetingApiBase();
			if (!base) {
				errorText = '설정 → 알림에서 hi-onion 서버 주소를 먼저 입력하세요.';
				return;
			}
			groups = await fetchGroups(base);
			// [모임명] ↔ 그룹 이름 정확 일치 매칭
			const match = groups.find((g) => g.name === info.prefill.groupName);
			if (match) groupId = match.id;
			else if (groups.length > 0)
				errorText = `'${info.prefill.groupName}' 그룹을 찾지 못했어요. 직접 선택하세요.`;
		} catch (e) {
			errorText = e instanceof Error ? e.message : String(e);
		} finally {
			loading = false;
		}
	});

	async function submit(): Promise<void> {
		if (!canSubmit) return;
		sending = true;
		errorText = '';
		try {
			const base = await getMeetingApiBase();
			const [y, mo, d] = dateStr.split('-').map((s) => parseInt(s, 10));
			const [h, mi] = timeStr.split(':').map((s) => parseInt(s, 10));
			await createMeeting(base, {
				groupId,
				title: title.trim(),
				location: location.trim(),
				startsAt: new Date(y, mo - 1, d, h, mi)
			});
			onsuccess();
		} catch (e) {
			errorText = e instanceof Error ? e.message : String(e);
			sending = false;
		}
	}
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="mr-backdrop" use:portal onclick={() => !sending && onclose()}></div>
<div class="mr-modal" use:portal role="dialog" aria-modal="true" aria-label="모임 등록">
	<h2>모임 등록</h2>
	{#if loading}
		<p class="mr-status">그룹 목록 불러오는 중…</p>
	{:else}
		<label>
			그룹
			<select bind:value={groupId} disabled={sending}>
				<option value="" disabled>선택하세요</option>
				{#each groups as g (g.id)}
					<option value={g.id}>{g.name}</option>
				{/each}
			</select>
		</label>
		<label>
			제목
			<input type="text" bind:value={title} disabled={sending} placeholder="모임 제목" />
		</label>
		<label>
			장소
			<input type="text" bind:value={location} disabled={sending} placeholder="(선택)" />
		</label>
		<div class="mr-row">
			<label>
				날짜
				<input type="date" bind:value={dateStr} disabled={sending} />
			</label>
			<label>
				시간
				<input type="time" bind:value={timeStr} disabled={sending} />
			</label>
		</div>
	{/if}
	{#if errorText}
		<p class="mr-error">{errorText}</p>
	{/if}
	<div class="mr-actions">
		<button type="button" class="mr-cancel" onclick={onclose} disabled={sending}>취소</button>
		<button type="button" class="mr-submit" onclick={submit} disabled={!canSubmit}>
			{sending ? '등록 중…' : '등록'}
		</button>
	</div>
</div>

<style>
	/* use:portal 로 <body> 마운트 — NoteWindow stacking context 탈출 (z-index 레이어 규약) */
	.mr-backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.4);
		z-index: var(--z-modal);
	}
	.mr-modal {
		position: fixed;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		z-index: var(--z-modal);
		background: var(--color-bg, #fff);
		color: var(--color-text, #222);
		border-radius: 12px;
		padding: clamp(16px, 4vw, 24px);
		width: min(92vw, 380px);
		box-shadow: 0 8px 32px rgba(0, 0, 0, 0.25);
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	h2 {
		margin: 0 0 4px;
		font-size: 1.1rem;
	}
	label {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: 0.85rem;
		flex: 1;
	}
	select,
	input {
		font: inherit;
		padding: 6px 8px;
		border: 1px solid var(--color-border, #ccc);
		border-radius: 6px;
		background: var(--color-bg, #fff);
		color: inherit;
	}
	.mr-row {
		display: flex;
		gap: 8px;
	}
	.mr-status {
		margin: 0;
		font-size: 0.85rem;
		opacity: 0.7;
	}
	.mr-error {
		margin: 0;
		font-size: 0.82rem;
		color: #c0392b;
	}
	.mr-actions {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
		margin-top: 4px;
	}
	.mr-actions button {
		font: inherit;
		padding: 7px 14px;
		border-radius: 6px;
		border: 1px solid var(--color-border, #ccc);
		background: var(--color-bg, #fff);
		color: inherit;
		cursor: pointer;
	}
	.mr-submit {
		background: #2f80ed;
		border-color: #2f80ed;
		color: #fff;
	}
	.mr-actions button:disabled {
		opacity: 0.5;
		cursor: default;
	}
</style>
