export const cookies = async () => ({ get: (_: string) => undefined as { value: string } | undefined, set() {}, delete() {} });
export const headers = async () => new Headers();
