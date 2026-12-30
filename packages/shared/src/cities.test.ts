import { cityInAddress } from './cities';

describe('cityInAddress', () => {
  it.each([
    ['Dizengoff 50, Tel Aviv', '5000'],
    ['דיזנגוף 50, תל אביב-יפו', '5000'],
    ['דיזנגוף 50 תל אביב', '5000'],
    ['הרצל 5 חיפה', '4000'],
    ['שדרות ירושלים 5, חיפה', '4000'],
    ['Herzl 5, Haifa, Israel', '4000'],
  ])('finds the locality of %s', (address, id) => {
    expect(cityInAddress(address)?.id).toBe(id);
  });

  it('finds none without one', () => {
    expect(cityInAddress('Dizengoff 50')).toBeUndefined();
    expect(cityInAddress('שדרות ירושלים 5')).toBeUndefined();
    expect(cityInAddress('Rue de Rivoli, Paris')).toBeUndefined();
    expect(cityInAddress('')).toBeUndefined();
  });
});
