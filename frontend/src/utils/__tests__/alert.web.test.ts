import { showAlert } from "../alert.web";

describe("showAlert (web)", () => {
  const originalAlert = window.alert;
  const originalConfirm = window.confirm;

  afterEach(() => {
    window.alert = originalAlert;
    window.confirm = originalConfirm;
  });

  it("uses window.alert for a plain message", () => {
    window.alert = jest.fn();
    showAlert("Titre", "Message");
    expect(window.alert).toHaveBeenCalledWith("Titre\n\nMessage");
  });

  it("runs the action when a cancel + action confirmation is accepted", () => {
    window.confirm = jest.fn(() => true);
    const onCancel = jest.fn();
    const onAction = jest.fn();
    showAlert("Retirer ?", "Détail", [
      { text: "Retour", style: "cancel", onPress: onCancel },
      { text: "Retirer", style: "destructive", onPress: onAction },
    ]);
    expect(window.confirm).toHaveBeenCalledWith("Retirer ?\n\nDétail");
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("falls back to cancel when every action is refused", () => {
    window.confirm = jest.fn(() => false);
    const onCancel = jest.fn();
    const onView = jest.fn();
    const onDelete = jest.fn();
    showAlert("Séance", undefined, [
      { text: "Retour", style: "cancel", onPress: onCancel },
      { text: "Consulter", onPress: onView },
      { text: "Supprimer", style: "destructive", onPress: onDelete },
    ]);
    expect(window.confirm).toHaveBeenCalledTimes(2);
    expect(onView).not.toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("offers each action in turn and runs the first accepted one", () => {
    window.confirm = jest.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    const onView = jest.fn();
    const onDelete = jest.fn();
    showAlert("Séance", "Que faire ?", [
      { text: "Retour", style: "cancel" },
      { text: "Consulter", onPress: onView },
      { text: "Supprimer", onPress: onDelete },
    ]);
    expect(window.confirm).toHaveBeenLastCalledWith("Séance\n\nQue faire ?\n\nSupprimer ?");
    expect(onView).not.toHaveBeenCalled();
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});
