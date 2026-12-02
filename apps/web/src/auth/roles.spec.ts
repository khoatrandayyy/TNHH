import { homePathFor } from './roles';

describe('homePathFor', () => {
  it('sends students to /student and staff to /staff', () => {
    expect(homePathFor('SV')).toBe('/student');
    expect(homePathFor('NV')).toBe('/staff');
  });
});
