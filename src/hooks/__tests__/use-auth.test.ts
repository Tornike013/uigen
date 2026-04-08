import { describe, test, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useAuth } from "../use-auth";
import * as actions from "@/actions";
import * as anonTracker from "@/lib/anon-work-tracker";
import * as getProjectsAction from "@/actions/get-projects";
import * as createProjectAction from "@/actions/create-project";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/actions", () => ({
  signIn: vi.fn(),
  signUp: vi.fn(),
}));

vi.mock("@/lib/anon-work-tracker", () => ({
  getAnonWorkData: vi.fn(),
  clearAnonWork: vi.fn(),
}));

vi.mock("@/actions/get-projects", () => ({
  getProjects: vi.fn(),
}));

vi.mock("@/actions/create-project", () => ({
  createProject: vi.fn(),
}));

describe("useAuth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("exposes signIn, signUp, and isLoading", () => {
    const { result } = renderHook(() => useAuth());
    expect(typeof result.current.signIn).toBe("function");
    expect(typeof result.current.signUp).toBe("function");
    expect(result.current.isLoading).toBe(false);
  });

  test("sets isLoading during signIn then resets it", async () => {
    vi.mocked(actions.signIn).mockResolvedValue({ success: false });
    vi.mocked(anonTracker.getAnonWorkData).mockReturnValue(null);

    const { result } = renderHook(() => useAuth());

    let signInPromise: Promise<unknown>;
    act(() => {
      signInPromise = result.current.signIn("a@b.com", "pw");
    });

    expect(result.current.isLoading).toBe(true);
    await act(async () => { await signInPromise; });
    expect(result.current.isLoading).toBe(false);
  });

  test("sets isLoading during signUp then resets it", async () => {
    vi.mocked(actions.signUp).mockResolvedValue({ success: false });
    vi.mocked(anonTracker.getAnonWorkData).mockReturnValue(null);

    const { result } = renderHook(() => useAuth());

    let signUpPromise: Promise<unknown>;
    act(() => {
      signUpPromise = result.current.signUp("a@b.com", "pw");
    });

    expect(result.current.isLoading).toBe(true);
    await act(async () => { await signUpPromise; });
    expect(result.current.isLoading).toBe(false);
  });

  test("returns the result from signIn action", async () => {
    vi.mocked(actions.signIn).mockResolvedValue({ success: false, error: "bad creds" });
    vi.mocked(anonTracker.getAnonWorkData).mockReturnValue(null);

    const { result } = renderHook(() => useAuth());
    let returned: unknown;
    await act(async () => {
      returned = await result.current.signIn("a@b.com", "wrong");
    });

    expect(returned).toEqual({ success: false, error: "bad creds" });
  });

  test("returns the result from signUp action", async () => {
    vi.mocked(actions.signUp).mockResolvedValue({ success: false, error: "exists" });
    vi.mocked(anonTracker.getAnonWorkData).mockReturnValue(null);

    const { result } = renderHook(() => useAuth());
    let returned: unknown;
    await act(async () => {
      returned = await result.current.signUp("a@b.com", "pw");
    });

    expect(returned).toEqual({ success: false, error: "exists" });
  });

  describe("handlePostSignIn — anon work present", () => {
    test("creates project from anon work and navigates to it", async () => {
      const anonWork = {
        messages: [{ role: "user", content: "hello" }],
        fileSystemData: { "/App.jsx": {} },
      };
      vi.mocked(anonTracker.getAnonWorkData).mockReturnValue(anonWork);
      vi.mocked(createProjectAction.createProject).mockResolvedValue({ id: "proj-anon" } as any);
      vi.mocked(actions.signIn).mockResolvedValue({ success: true });

      const { result } = renderHook(() => useAuth());
      await act(async () => { await result.current.signIn("a@b.com", "pw"); });

      expect(createProjectAction.createProject).toHaveBeenCalledWith(
        expect.objectContaining({
          messages: anonWork.messages,
          data: anonWork.fileSystemData,
        })
      );
      expect(anonTracker.clearAnonWork).toHaveBeenCalled();
      expect(mockPush).toHaveBeenCalledWith("/proj-anon");
      expect(getProjectsAction.getProjects).not.toHaveBeenCalled();
    });
  });

  describe("handlePostSignIn — no anon work, existing projects", () => {
    test("navigates to the most recent project", async () => {
      vi.mocked(anonTracker.getAnonWorkData).mockReturnValue(null);
      vi.mocked(getProjectsAction.getProjects).mockResolvedValue([
        { id: "proj-1" },
        { id: "proj-2" },
      ] as any);
      vi.mocked(actions.signIn).mockResolvedValue({ success: true });

      const { result } = renderHook(() => useAuth());
      await act(async () => { await result.current.signIn("a@b.com", "pw"); });

      expect(mockPush).toHaveBeenCalledWith("/proj-1");
      expect(createProjectAction.createProject).not.toHaveBeenCalled();
    });
  });

  describe("handlePostSignIn — no anon work, no existing projects", () => {
    test("creates a new project and navigates to it", async () => {
      vi.mocked(anonTracker.getAnonWorkData).mockReturnValue(null);
      vi.mocked(getProjectsAction.getProjects).mockResolvedValue([] as any);
      vi.mocked(createProjectAction.createProject).mockResolvedValue({ id: "proj-new" } as any);
      vi.mocked(actions.signIn).mockResolvedValue({ success: true });

      const { result } = renderHook(() => useAuth());
      await act(async () => { await result.current.signIn("a@b.com", "pw"); });

      expect(createProjectAction.createProject).toHaveBeenCalledWith(
        expect.objectContaining({ messages: [], data: {} })
      );
      expect(mockPush).toHaveBeenCalledWith("/proj-new");
    });
  });

  test("does not call handlePostSignIn when signIn fails", async () => {
    vi.mocked(actions.signIn).mockResolvedValue({ success: false });

    const { result } = renderHook(() => useAuth());
    await act(async () => { await result.current.signIn("a@b.com", "pw"); });

    expect(getProjectsAction.getProjects).not.toHaveBeenCalled();
    expect(createProjectAction.createProject).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  test("does not call handlePostSignIn when signUp fails", async () => {
    vi.mocked(actions.signUp).mockResolvedValue({ success: false });

    const { result } = renderHook(() => useAuth());
    await act(async () => { await result.current.signUp("a@b.com", "pw"); });

    expect(getProjectsAction.getProjects).not.toHaveBeenCalled();
    expect(createProjectAction.createProject).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  test("anon work with empty messages falls through to getProjects", async () => {
    vi.mocked(anonTracker.getAnonWorkData).mockReturnValue({
      messages: [],
      fileSystemData: {},
    });
    vi.mocked(getProjectsAction.getProjects).mockResolvedValue([{ id: "proj-1" }] as any);
    vi.mocked(actions.signIn).mockResolvedValue({ success: true });

    const { result } = renderHook(() => useAuth());
    await act(async () => { await result.current.signIn("a@b.com", "pw"); });

    expect(createProjectAction.createProject).not.toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith("/proj-1");
  });
});
