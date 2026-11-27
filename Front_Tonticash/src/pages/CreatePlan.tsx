import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

/**
 * Legacy redirect: /plans/create is no longer used directly.
 * - type=group  → /tontines/create
 * - otherwise   → /cotisations/create
 */
const CreatePlan = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    const type = searchParams.get("type");
    if (type === "group") {
      navigate("/tontines/create", { replace: true });
    } else {
      navigate("/cotisations/create", { replace: true });
    }
  }, [navigate, searchParams]);

  return null;
};

export default CreatePlan;
