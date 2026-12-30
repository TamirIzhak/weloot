import en from '../locales/en.json';
import he from '../locales/he.json';

// Outside `ios`, Expo also writes these to Android's strings.xml, for these languages only, and Android's release
// check then fails the build (#112).
it('keeps the permission texts iOS-only, in both languages', () => {
  expect(Object.keys(en)).toEqual(['ios']);
  expect(Object.keys(he)).toEqual(['ios']);
  expect(Object.keys(he.ios)).toEqual(Object.keys(en.ios));
});
