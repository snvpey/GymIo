import { apiClient } from "./apiClient";

export interface Muscle {
  code: string;
  name: string;
  parentCode: string | null;
  frontPositionX: number | null;
  frontPositionY: number | null;
  backPositionX: number | null;
  backPositionY: number | null;
}

export const muscleService = {
  listAll: () => apiClient.get<Muscle[]>("/muscles"),
};
