export type Segment = {
  id: number;
  start: number; // giây
  end: number;
  textEn: string;
  textVi?: string; // YouTube's auto-translation; "" when merged into the previous line
};
