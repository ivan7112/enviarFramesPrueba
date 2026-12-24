import { BackHandOutlined, SensorsOutlined, VideocamOutlined } from "@mui/icons-material";
import { Box, Typography } from "@mui/material";
import type { ReactNode } from "react";
import type { SessionMode } from "../types/backend";
import { palette } from "../theme";

interface ModeOption {
  mode: SessionMode;
  label: string;
  description: string;
  icon: ReactNode;
}

const MODE_OPTIONS: ModeOption[] = [
  {
    mode: "video",
    label: "Full video",
    description: "Records locally and sends one complete WebM video when you press End.",
    icon: <VideocamOutlined fontSize="small" />,
  },
  {
    mode: "stream",
    label: "Stream",
    description:
      "Records a complete WebM clip every X camera frames and sends it while the session is running.",
    icon: <SensorsOutlined fontSize="small" />,
  },
  {
    mode: "detection",
    label: "Detection",
    description:
      "Sends a JPEG frame with its gesture detection when a gesture appears or changes.",
    icon: <BackHandOutlined fontSize="small" />,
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
      sx={{ display: "grid", gap: 1 }}
    >
      {MODE_OPTIONS.map((option) => {
        const selected = selectedMode === option.mode;
        return (
          <Box
            key={option.mode}
            component="button"
            type="button"
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => onSelect(option.mode)}
            sx={{
              display: "grid",
              gridTemplateColumns: "20px minmax(0, 1fr) 14px",
              columnGap: 1.5,
              alignItems: "start",
              width: "100%",
              textAlign: "left",
              font: "inherit",
              color: "inherit",
              cursor: disabled ? "not-allowed" : "pointer",
              backgroundColor: selected ? "rgba(241, 237, 228, 0.06)" : "transparent",
              border: "1px solid",
              borderColor: selected ? palette.ink : palette.line,
              borderRadius: 1,
              px: 1.75,
              py: 1.5,
              transition: "border-color 120ms ease, background-color 120ms ease",
              "&:hover": disabled
                ? undefined
                : {
                    borderColor: selected ? palette.ink : "rgba(241, 237, 228, 0.35)",
                  },
              "&:disabled": {
                opacity: 0.55,
                cursor: "not-allowed",
              },
            }}
          >
            <Box sx={{ display: "flex", color: selected ? "text.primary" : "text.secondary", mt: "1px" }}>
              {option.icon}
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography
                component="span"
                sx={{ display: "block", fontSize: "0.9375rem", fontWeight: 600, lineHeight: 1.3 }}
              >
                {option.label}
              </Typography>
              <Typography
                component="span"
                variant="body2"
                color="text.secondary"
                sx={{ display: "block", mt: 0.5, fontSize: "0.8125rem", lineHeight: 1.5 }}
              >
                {option.description}
              </Typography>
            </Box>
            <Box
              aria-hidden="true"
              sx={{
                width: 12,
                height: 12,
                mt: "4px",
                borderRadius: "50%",
                border: `1px solid ${selected ? palette.ink : palette.muted}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {selected && (
                <Box
                  sx={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: palette.ink }}
                />
              )}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}
