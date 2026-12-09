export interface CustomerTag {
  id: string;
  customerId: number;
  tagId: string;

  tag: {
    name: string;
    color: string;
  };
}