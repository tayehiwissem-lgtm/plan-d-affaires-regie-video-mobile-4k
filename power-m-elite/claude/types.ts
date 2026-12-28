export type Files = { upload(b: Blob, o: { type: string }): Promise<{ id: string }>; delete(id: string): Promise<unknown> };
export type Downloads = { save(o: { filename: string; data: Blob }): Promise<unknown> };
export type Sample = { json(input: string, o: object): Promise<unknown>; limits(): Promise<{ images?: object }> };
export type Viewer = { canEdit(): Promise<boolean | null> | boolean | null };
declare global { interface Window { claude?: { use(name: string): Promise<unknown> } } }
