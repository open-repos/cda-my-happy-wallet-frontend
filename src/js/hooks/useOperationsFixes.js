import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  chargesApi,
  revenusApi,
} from "../slices/operationsFixes/operationsFixesSlice";

export const useOperationsFixes = () => {
  const dispatch = useDispatch();
  const { charges, revenus } = useSelector((state) => state.operationsFixes);

  useEffect(() => {
    dispatch(chargesApi());
    dispatch(revenusApi());
  }, [dispatch]);

  const collections = [charges, revenus];
  return {
    hasFixedOperations: collections.some(
      ({ isSuccess, data }) => isSuccess && data?.length > 0
    ),
    fixedOperationsSettled: collections.every(
      ({ isSuccess, isError }) => isSuccess || isError
    ),
  };
};
