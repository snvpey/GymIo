import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import { userService } from "@/services/userService";
import { secureStorage } from "@/utils/secureStorage";
import { BodyVariant, resolveBodyVariant } from "./bodyModel";

const CHOICE_STORAGE_KEY = "gymio.bodyModel.choice";

interface BodyModelChoiceState {
  /** Mannequin picked in Profil, used only when the sex question says "non précisé" or is unanswered. */
  choice: BodyVariant;
  loaded: boolean;
  setChoice: (choice: BodyVariant) => void;
  load: () => void;
}

/** Kept on the device, like the theme. */
export const useBodyModelChoice = create<BodyModelChoiceState>((set, get) => ({
  choice: "male",
  loaded: false,
  setChoice: (choice) => {
    set({ choice });
    secureStorage.setItem(CHOICE_STORAGE_KEY, choice).catch(() => {});
  },
  load: () => {
    if (get().loaded) return;
    set({ loaded: true });
    secureStorage
      .getItem(CHOICE_STORAGE_KEY)
      .then((stored) => {
        if (stored === "male" || stored === "female") set({ choice: stored });
      })
      .catch(() => {});
  },
}));

/** Mannequin for the signed-in person (GYM-155): their sex answer first, then their choice in Profil. */
export function useBodyVariant(): BodyVariant {
  const sex = useQuery({ queryKey: ["profile"], queryFn: userService.getProfile }).data?.sex;
  const choice = useBodyModelChoice((state) => state.choice);
  const load = useBodyModelChoice((state) => state.load);
  useEffect(() => {
    load();
  }, [load]);
  return resolveBodyVariant(sex, choice);
}
