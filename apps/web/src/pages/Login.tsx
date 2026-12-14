import { zodResolver } from "@hookform/resolvers/zod";
import { type LoginInput, loginSchema } from "@jsflow/shared";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router";
import { toast } from "sonner";

import { OAuthButtons } from "../components/OAuthButtons";
import { BentoGrid, Tile } from "../components/ui/bento";
import { useT } from "../i18n/index";
import { AnalyticsEvents, track } from "../utils/analytics";
import { loginUser } from "../utils/auth";

interface LoginProps {
  darkMode?: boolean;
}

const Login = ({ darkMode }: LoginProps) => {
  void darkMode;
  const t = useT();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = async (values: LoginInput) => {
    try {
      const data = await loginUser(values);
      track(AnalyticsEvents.Login);
      toast.success(data.message || "Login successful");
      navigate(data.user.role === "admin" ? "/admin" : "/dashboard");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Something went wrong",
      );
    }
  };

  return (
    <BentoGrid className="min-h-[72vh] content-center py-10 md:py-16">
      <Tile
        span={4}
        tabletSpan={4}
        className="p-8 md:col-start-2 lg:col-start-5"
      >
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <h2 className="font-display mb-3 text-center text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t("auth.loginTitle")}
          </h2>

          <p className="mb-6 text-center text-sm text-slate-500 dark:text-slate-400">
            {t("auth.loginSubtitle")}
          </p>

          <div className="mb-4">
            <input
              type="email"
              placeholder="Enter your email"
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
              {...register("email")}
              className="ui-input"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                {errors.email.message}
              </p>
            )}
          </div>

          <div className="mb-6">
            <input
              type="password"
              placeholder="Enter your password"
              autoComplete="current-password"
              aria-invalid={Boolean(errors.password)}
              {...register("password")}
              className="ui-input"
            />
            {errors.password && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                {errors.password.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-control bg-accent w-full py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
          >
            {isSubmitting ? t("auth.loggingIn") : t("nav.login")}
          </button>

          <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
            {t("auth.noAccountPrefix")}{" "}
            <button
              type="button"
              onClick={() => navigate("/register")}
              className="text-accent cursor-pointer font-semibold hover:underline dark:text-cyan-300"
            >
              {t("nav.register")}
            </button>
          </p>
        </form>
        <OAuthButtons />
      </Tile>
    </BentoGrid>
  );
};

export default Login;
