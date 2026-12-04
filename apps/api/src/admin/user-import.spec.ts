import { parseUserCsv } from './user-import';

const H = 'email,ho_ten,vai_tro,ma_sv,nganh';

it('reads rows with quotes, BOM, CRLF and blank lines; trims and lower-cases emails', () => {
  const rows = parseUserCsv(`\uFEFF${H}\r\n SV.A@dt06.test ,"Nguyễn, Văn A",sv,se180001,SE\r\n\r\nnv.b@dt06.test,Lê B,NV,,\r\n`);
  expect(rows).toEqual([
    { line: 2, email: 'sv.a@dt06.test', fullName: 'Nguyễn, Văn A', role: 'SV', studentCode: 'SE180001', majorCode: 'SE', currentSemester: '', errors: [] },
    { line: 4, email: 'nv.b@dt06.test', fullName: 'Lê B', role: 'NV', studentCode: '', majorCode: '', currentSemester: '', errors: [] },
  ]);
});

it('collects every problem of a row and duplicates inside the file', () => {
  const rows = parseUserCsv(`${H}\nkhong-email,,AD,,\nx@dt06.test,X,SV,,SE\nnv@dt06.test,N,NV,NV1,SE\nd@dt06.test,D,SV,SE000001,SE\nd@dt06.test,D2,SV,SE000001,SE`);
  expect(rows[0].errors).toEqual(['Email không hợp lệ', 'Thiếu họ tên', 'Vai trò chỉ được là SV hoặc NV']);
  expect(rows[1].errors).toEqual(['Sinh viên phải có mã sinh viên']);
  expect(rows[2].errors).toEqual(['Nhân viên không có mã sinh viên hay ngành']);
  expect(rows[4].errors).toEqual(['Email trùng dòng 5', 'Mã sinh viên trùng dòng 5']);
});

it('requires a student code made of the major code and 6 digits', () => {
  const rows = parseUserCsv(`${H}\na@dt06.test,A,SV,SV001,SE\nb@dt06.test,B,SV,SE180002,SS\nc@dt06.test,C,SV,SS180003,\nd@dt06.test,D,SV,ss180004,SS`);
  expect(rows.map((r) => r.errors)).toEqual([
    ['Mã sinh viên phải là SE + 6 chữ số, ví dụ SE180001'],
    ['Mã sinh viên phải là SS + 6 chữ số, ví dụ SS180001'],
    ['Sinh viên phải có ngành'],
    [],
  ]);
  expect(rows[3].studentCode).toBe('SS180004');
});

it('accepts an optional ky_hien_tai column and validates it', () => {
  const rows = parseUserCsv(`${H},ky_hien_tai\na@dt06.test,A,SV,SE000001,SE,2\nb@dt06.test,B,NV,,,3\nc@dt06.test,C,SV,SE000003,SE,12\nd@dt06.test,D,NV,,,1`);
  expect(rows.map((r) => [r.currentSemester, r.errors])).toEqual([
    ['2', []],
    ['3', ['Chỉ sinh viên mới có kỳ hiện tại']],
    ['12', ['Kỳ hiện tại phải từ 0 đến 9']],
    ['1', ['Chỉ sinh viên mới có kỳ hiện tại']],
  ]);
  expect(parseUserCsv(`${H}\na@dt06.test,A,SV,SE000001,SE\n`)[0].currentSemester).toBe('');
});

it.each([
  ['a wrong header', 'mail,ten\na@dt06.test,A', /tiêu đề/],
  ['a row missing the semester cell', `${H},ky_hien_tai\na@dt06.test,A,SV,A1,SE`, /cần 6 cột/],
  ['a wrong column count', `${H}\na@dt06.test,A,SV`, /Dòng 2/],
  ['too many rows', `${H}\n${Array.from({ length: 501 }, (_, i) => `u${i}@dt06.test,U,NV,,`).join('\n')}`, /500/],
  ['an empty file', `${H}\n`, /không có dòng/],
])('rejects %s', (_c, csv, message) => {
  expect(() => parseUserCsv(csv)).toThrow(message);
});
