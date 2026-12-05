import { expect, test } from 'bun:test';
import { mergeLiveErrors } from './live-errors';

test('a touched field shows what the check finds now; untouched fields keep their messages', () => {
  const previous = { name: ['too short'], email: ['server says taken'], 'address.city': ['required'] };
  const found = { name: ['too long'], slug: ['required'], 'address.city': ['required'] };
  expect(mergeLiveErrors(previous, found, new Set(['name']))).toEqual({ email: ['server says taken'], 'address.city': ['required'], name: ['too long'] });
});

test('a fixed value loses its message, a server error goes once the field changes', () => {
  expect(mergeLiveErrors({ name: ['too short'], email: ['taken'] }, {}, new Set(['name', 'email']))).toEqual({});
});

test('nested paths belong to their top-level field', () => {
  expect(mergeLiveErrors({ 'address.city': ['required'] }, { 'address.zip': ['bad'] }, new Set(['address']))).toEqual({ 'address.zip': ['bad'] });
});

test('an untouched empty field never says required before a save', () => {
  expect(mergeLiveErrors({}, { title: ['required'], name: ['too short'] }, new Set(['name']))).toEqual({ name: ['too short'] });
});
