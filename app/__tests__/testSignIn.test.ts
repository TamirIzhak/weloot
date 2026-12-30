import { canUseTestSignIn, isTestSignInOn, setTestSignIn } from '@/features/auth/testSignIn';

let mockProject = '';
const mockAuthSettings = { appVerificationDisabledForTesting: false };
jest.mock('@react-native-firebase/app', () => ({
  getApp: () => ({ options: { projectId: mockProject } }),
}));
jest.mock('@react-native-firebase/auth', () => ({
  getAuth: () => ({ settings: mockAuthSettings }),
}));

beforeEach(() => {
  mockAuthSettings.appVerificationDisabledForTesting = false;
});

describe('sign-in with test numbers', () => {
  it('goes on and off in development', () => {
    mockProject = 'development-1c64a';
    expect(isTestSignInOn()).toBe(false);
    setTestSignIn(true);
    expect(isTestSignInOn()).toBe(true);
    setTestSignIn(false);
    expect(isTestSignInOn()).toBe(false);
  });

  it.each(['staging-d0c10', 'weloot-c5fb2'])('can never go on in %s', (project) => {
    mockProject = project;
    setTestSignIn(true);
    expect(canUseTestSignIn()).toBe(false);
    expect(mockAuthSettings.appVerificationDisabledForTesting).toBe(false);
  });
});
