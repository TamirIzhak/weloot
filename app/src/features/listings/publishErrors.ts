/** What to say for each reason the server gives for not publishing; trying the same again doesn't help. */
export const PUBLISH_ERROR_KEYS: Record<string, string> = {
  unknownLocation: 'listings.errors.unknownLocation',
  wrongPlatform: 'listings.errors.wrongPlatform',
  unknownGame: 'listings.errors.unknownGame',
  phoneRequired: 'listings.errors.phoneRequired',
  profileRequired: 'listings.errors.profileRequired',
};
