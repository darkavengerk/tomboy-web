import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mintToken, verifyToken, extractBearer, passwordMatches } from './auth.js';

const SECRET = 'test-secret';
const DAY_MS = 24 * 60 * 60 * 1000;

test('fresh token verifies', () => {
	assert.equal(verifyToken(SECRET, mintToken(SECRET)), true);
});

test('token never expires — a year-old token still verifies', () => {
	const issuedAt = Date.now() - 365 * DAY_MS;
	assert.equal(verifyToken(SECRET, mintToken(SECRET, issuedAt)), true);
});

test('token minted with a different secret is rejected', () => {
	assert.equal(verifyToken(SECRET, mintToken('other-secret')), false);
});

test('tampered signature is rejected', () => {
	const token = mintToken(SECRET);
	const [issuedAt, sig] = token.split('.');
	const flipped = sig.startsWith('0') ? '1' + sig.slice(1) : '0' + sig.slice(1);
	assert.equal(verifyToken(SECRET, `${issuedAt}.${flipped}`), false);
});

test('malformed tokens are rejected', () => {
	assert.equal(verifyToken(SECRET, undefined), false);
	assert.equal(verifyToken(SECRET, ''), false);
	assert.equal(verifyToken(SECRET, 'no-dot'), false);
	assert.equal(verifyToken(SECRET, '.abcdef'), false);
	assert.equal(verifyToken(SECRET, '123.'), false);
});

test('extractBearer parses only well-formed headers', () => {
	assert.equal(extractBearer('Bearer abc123'), 'abc123');
	assert.equal(extractBearer('bearer abc123'), 'abc123');
	assert.equal(extractBearer('Basic abc123'), undefined);
	assert.equal(extractBearer(undefined), undefined);
});

test('passwordMatches compares exactly', () => {
	assert.equal(passwordMatches('hunter2', 'hunter2'), true);
	assert.equal(passwordMatches('hunter2', 'hunter3'), false);
	assert.equal(passwordMatches('hunter', 'hunter2'), false);
});
