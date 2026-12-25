export type NewPageData = {
  name: string;
  image?: string;
  image_dim?: number;
  items?: PageItem[];
  pos?: number;
};

export type Page = {
  page_id: string;
  profile_id: string;
  name: string;
  image: string;
  /** Darkening of the background image in percent (0 - 80), default 70. */
  image_dim?: number;
  items: PageItem[];
  pos: number;
};

export type PageItem = {
  entity_id?: string;
  group_id?: string;
  pos: number;
};
