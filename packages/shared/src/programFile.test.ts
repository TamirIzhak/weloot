import { isProgramFile } from './conversations';

describe('isProgramFile', () => {
  it.each(['game.apk', 'GAME.APK', 'setup.exe', 'receipt.pdf.apk', 'a.apk ', 'a.exe.'])(
    'refuses %s',
    (name) => expect(isProgramFile(name)).toBe(true),
  );
  it.each(['receipt.pdf', 'apk', 'apk.txt', 'חשבונית.pdf', 'photo.heic', 'list.xlsx'])(
    'takes %s',
    (name) => expect(isProgramFile(name)).toBe(false),
  );
});
