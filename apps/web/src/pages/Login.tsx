import { zodResolver } from "@hookform/resolvers/zod";
import { type LoginInput, loginSchema } from "@jsflow/shared";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router";
import { toast } from "sonner";

import { loginUser } from "../utils/auth";

interface LoginProps {
  darkMode?: boolean;
}

const Login = ({ darkMode }: LoginProps) => {
  void darkMode;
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
      toast.success(data.message || "Login successful");
      navigate(data.user.role === "admin" ? "/admin" : "/dashboard");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Something went wrong",
      );
    }
  };

  return (
    <div className="m-0 flex min-h-[82vh] items-center justify-center transition">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white/85 p-8 shadow-xl backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/80">
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <h2 className="mb-3 text-center text-3xl font-black text-slate-900 dark:text-white">
            Welcome Back
          </h2>

          <p className="mb-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Login to continue using JS Flow
          </p>

          <div className="mb-4">
            <input
              type="email"
              placeholder="Enter your email"
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
              {...register("email")}
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-slate-800 transition outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-400/40 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-slate-800 transition outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-400/40 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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
            className="w-full rounded-xl bg-cyan-600 py-2.5 font-semibold text-white shadow-lg shadow-cyan-400/25 transition hover:bg-cyan-700 disabled:opacity-50"
          >
            {isSubmitting ? "Logging in..." : "Login"}
          </button>

          <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Do not have an account?{" "}
            <button
              type="button"
              onClick={() => navigate("/register")}
              className="cursor-pointer font-semibold text-cyan-600 hover:underline dark:text-cyan-400"
            >
              Register
            </button>
          </p>
        </form>
      </div>
    </div>
  );
};

export default Login;
