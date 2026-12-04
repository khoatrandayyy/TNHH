import { majorFromStudentCode, normalizeStudentCode, studentCodeError } from './student-code';

describe('studentCodeError', () => {
  it('accepts the major code followed by 6 digits', () => {
    expect(studentCodeError('SE180728', 'SE')).toBeNull();
    expect(studentCodeError('SS180002', 'SS')).toBeNull();
  });

  it('requires a major so the prefix can be checked', () => {
    expect(studentCodeError('SE180728', null)).toBe('Sinh viên phải có ngành');
    expect(studentCodeError('SE180728', '')).toBe('Sinh viên phải có ngành');
  });

  it.each(['SV001', 'SE18072', 'SE1807281', 'SE18A728', 'SS180728', ' SE180728'])('rejects %s for an SE student', (code) => {
    expect(studentCodeError(code, 'SE')).toBe('Mã sinh viên phải là SE + 6 chữ số, ví dụ SE180001');
  });
});

describe('majorFromStudentCode', () => {
  it('finds the major by the code prefix, longest code first', () => {
    expect(majorFromStudentCode('SE180728', ['SS', 'SE'])).toBe('SE');
    expect(majorFromStudentCode('SSA180001', ['SS', 'SSA'])).toBe('SSA');
    expect(majorFromStudentCode('SV001', ['SS', 'SE'])).toBeNull();
    expect(majorFromStudentCode('', ['SE'])).toBeNull();
  });
});

describe('normalizeStudentCode', () => {
  it('trims and upper-cases', () => {
    expect(normalizeStudentCode(' se180728 ')).toBe('SE180728');
    expect(normalizeStudentCode(null)).toBe('');
  });
});
