import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  chargesApi,
  revenusApi,
} from "../slices/operationsFixes/operationsFixesSlice";

export const useOperationsFixes = () => {
  const [fixedOperationsSettled, setFixedOperationsSettled] = useState(false);
  const dispatch = useDispatch();
  const { charges, revenus } = useSelector((state) => state.operationsFixes);

  useEffect(() => {
    let active = true;
    Promise.all([dispatch(chargesApi()), dispatch(revenusApi())]).then(() => {
      if (active) setFixedOperationsSettled(true);
    });
    return () => {
      active = false;
    };
  }, [dispatch]);

  return {
    hasFixedOperations:
      fixedOperationsSettled &&
      [charges, revenus].some(
        ({ isSuccess, data }) => isSuccess && data?.length > 0
      ),
    fixedOperationsSettled,
  };
};
