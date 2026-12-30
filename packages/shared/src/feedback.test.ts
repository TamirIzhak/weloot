import { feedbackInputSchema } from './feedback';

const app = { version: '0.6.0', os: 'android 15', language: 'he' };

describe('feedbackInputSchema', () => {
  it('takes a message, with a contact and screenshots only when given', () => {
    expect(feedbackInputSchema.parse({ kind: 'bug', text: '  It crashed ', app })).toEqual({
      kind: 'bug',
      text: 'It crashed',
      app,
    });
    expect(
      feedbackInputSchema.safeParse({
        kind: 'idea',
        text: 'A dark mode',
        contact: 'me@example.com',
        photoIds: ['a1b2c3d4'],
        app,
      }).success,
    ).toBe(true);
  });

  it.each([
    ['a blank message', { text: '      ' }],
    ['a message that is too long', { text: 'x'.repeat(2001) }],
    ['another kind', { kind: 'spam' }],
    ['a path instead of a photo ID', { photoIds: ['../x/y'] }],
    ['too many photos', { photoIds: ['a1b2c3d1', 'a1b2c3d2', 'a1b2c3d3', 'a1b2c3d4'] }],
  ])('refuses %s', (_, change) => {
    const input = { kind: 'bug', text: 'It crashed', app, ...change };
    expect(feedbackInputSchema.safeParse(input).success).toBe(false);
  });
});
