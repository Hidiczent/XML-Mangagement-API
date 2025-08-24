import { Parser, ParseResult } from '../registry';

// โครงแบบตัวอย่าง <Users><User>...</User></Users> หรือ <Root><Users>..</Users></Root>
function findArray(json: any): any[] | null {
    if (Array.isArray(json?.Users?.User)) return json.Users.User;
    if (Array.isArray(json?.Root?.Users?.User)) return json.Root.Users.User;
    return null;
}

export const usersRootParser: Parser = {
    name: 'USERS_ROOT',
    detect(json) {
        return !!findArray(json);
    },
    normalize(json): ParseResult {
        const arr = findArray(json) || [];
        const rows = arr.map((u: any) => ({
            id: String(u.user_id ?? u.Id ?? u.uid ?? ''),
            name: u.user_name ?? u.FullName ?? u.name ?? '',
            ip_address: u.ip_address ?? '',
            sms_header: u.sms_header ?? '',
            ltc_master: u.ltc_master ?? '',
            tpl_master: u.tpl_master ?? '',
            user_type: u.user_type ?? '',
            encrypt_type: u.encrypt_type ?? '',
            decrypt_sms: u.decrypt_sms ?? '',
            payment: u.payment ?? '',
            topup: u.topup ?? '',
            sms: u.sms ?? '',
            // เก็บคอลัมน์ไม่รู้จักลงไปด้วย (preserve)
            ...u,
        }));
        const columns = Array.from(
            rows.reduce((s, r) => { Object.keys(r).forEach(k => s.add(k)); return s; }, new Set<string>(['id', 'name']))
        );
        const listFields = ['ip_address', 'sms_header'].filter(k => columns.includes(k));
        const filterKey = 'id';
        return { kind: 'USERS_ROOT', rows, columns, listFields, filterKey };
    }
};
