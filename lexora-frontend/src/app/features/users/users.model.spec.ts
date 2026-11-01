import { displayName, grantGroups, sameUser } from './users.model';

describe('users', () => {
  it('groups the catalogue in screen order with what the user holds', () => {
    const groups = grantGroups(
      ['admin:users', 'invoicing:folder_search', 'booking:tax_summary', 'invoicing:invoice_create', 'invoicing:new_page'],
      ['invoicing:folder_search', 'admin:users'],
    );
    expect(groups.map((g) => g.key)).toEqual(['folders', 'invoicing', 'reports', 'admin', 'other']);
    expect(groups[0]).toEqual({ key: 'folders', rows: [{ key: 'invoicing:folder_search', granted: true }], granted: 1 });
    expect(groups[1].granted).toBe(0);
    expect(groups.at(-1)!.rows[0].key).toBe('invoicing:new_page');
  });

  it('names users and compares them without case', () => {
    expect(displayName({ username: 'mm', firstName: 'Marna', lastName: 'Müller' })).toBe('Marna Müller');
    expect(displayName({ username: 'mm' })).toBe('mm');
    expect(sameUser('Demo', 'demo')).toBe(true);
    expect(sameUser('demo', undefined)).toBe(false);
  });
});
