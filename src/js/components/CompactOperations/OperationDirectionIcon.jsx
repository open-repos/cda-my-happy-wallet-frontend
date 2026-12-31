import React from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowDown, faArrowUp } from "@fortawesome/free-solid-svg-icons";

export const OperationDirectionIcon = ({ incoming = false }) => (
  <FontAwesomeIcon
    icon={incoming ? faArrowDown : faArrowUp}
    aria-hidden="true"
  />
);
