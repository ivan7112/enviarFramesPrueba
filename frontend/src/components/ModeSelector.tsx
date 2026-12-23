import { BackHandOutlined, SensorsOutlined, VideocamOutlined } from "@mui/icons-material";
import { Box, Button, Tooltip } from "@mui/material";
import type { ReactNode } from "react";
import type { SessionMode } from "../types/backend";

interface ModeOption {
  mode: SessionMode;
  label: string;
  tooltip: string;
  icon: ReactNode;
}

const MODE_OPTIONS: ModeOption[] = [
  {
    mode: "video",
    label: "Full video",
    tooltip: "Records locally and sends one complete WebM video when you press End.",
    icon: <VideocamOutlined />,
  },
  {
    mode: "stream",
    label: "Stream",
    tooltip: "Records a complete WebM clip every X camera frames and sends it while the session is running.",
    icon: <SensorsOutlined />,
  },
  {
    mode: "detection",
    label: "Detection",
    tooltip: "Sends a JPEG frame with its gesture detection when a gesture appears or changes.",
    icon: <BackHandOutlined />,
  },
];

interface ModeSelectorProps {
  selectedMode: SessionMode | null;
  disabled: boolean;
  onSelect: (mode: SessionMode) => void;
}

export function ModeSelector({ selectedMode, disabled, onSelect }: ModeSelectorProps) {
  return (
    <Box
      role="group"
      aria-label="Sending mode"
      sx={{ display: "flex", flexWrap: "wrap", gap: 1.5 }}
    >
      {MODE_OPTIONS.map((option) => {
        const selected = selectedMode === option.mode;
        return (
          <Tooltip key={option.mode} title={option.tooltip} disableInteractive>
            <span>
              <Button
                variant={selected ? "contained" : "outlined"}
                color="primary"
                startIcon={option.icon}
                aria-pressed={selected}
                disabled={disabled}
                onClick={() => onSelect(option.mode)}
              >
                {option.label}
              </Button>
            </span>
          </Tooltip>
        );
      })}
    </Box>
  );
}
