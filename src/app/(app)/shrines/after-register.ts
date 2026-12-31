/** 参拝・御朱印の記録中に寺社を登録したとき、登録後に進む画面 */
export const afterRegister = {
  visit: { chooseHref: "/visits/new", recordHref: (id: string) => `/shrines/${id}/visits/new` },
  goshuin: { chooseHref: "/goshuin/new", recordHref: (id: string) => `/shrines/${id}/goshuin/new` },
};

export type AfterRegister = keyof typeof afterRegister;

export function isAfterRegister(value: unknown): value is AfterRegister {
  return value === "visit" || value === "goshuin";
}
