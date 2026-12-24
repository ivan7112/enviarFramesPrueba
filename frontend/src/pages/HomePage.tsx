import {
  BackHandOutlined,
  SensorsOutlined,
  VideocamOutlined,
} from "@mui/icons-material";
import { Box, Button, Paper, Typography } from "@mui/material";
import type { ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";
import { SignalDiagram } from "../components/SignalDiagram";
import { monoFontFamily, palette } from "../theme";

interface ModeDescription {
  mode: "video" | "stream" | "detection";
  title: string;
  description: string;
  icon: ReactNode;
}

const MODES: ModeDescription[] = [
  {
    mode: "video",
    title: "Full video",
    description:
      "Records the camera feed locally and sends one complete WebM video when you press End.",
    icon: <VideocamOutlined fontSize="small" />,
  },
  {
    mode: "stream",
    title: "Stream",
    description:
      "Records short, independent WebM clips and sends one every X camera frames.",
    icon: <SensorsOutlined fontSize="small" />,
  },
  {
    mode: "detection",
    title: "Detection",
    description:
      "Runs a public gesture-recognition model locally and sends a frame with its detection only when a gesture appears or changes.",
    icon: <BackHandOutlined fontSize="small" />,
  },
];

export function HomePage() {
  return (
    <Box>
      <Box
        sx={{
          display: "grid",
          gap: { xs: 5, md: 6 },
          gridTemplateColumns: { xs: "1fr", md: "minmax(0, 7fr) minmax(0, 5fr)" },
          alignItems: "center",
        }}
      >
        <Box component="section">
          <Typography
            variant="h1"
            sx={{
              fontSize: { xs: "2.5rem", md: "3.75rem" },
              maxWidth: "15ch",
            }}
          >
            Camera-to-backend streaming, three ways.
          </Typography>
          <Typography
            color="text.secondary"
            sx={{ mt: 3, lineHeight: 1.65, maxWidth: "54ch", fontSize: "1.0625rem" }}
          >
            A technical playground for sending camera frames to a Fastify backend in three
            different ways. Record a complete video, send short video clips at a chosen
            interval, or send a frame only when a local gesture model recognizes a gesture.
          </Typography>
          <Button
            component={RouterLink}
            to="/detection"
            variant="contained"
            size="large"
            sx={{ mt: 4 }}
          >
            Open Detection
          </Button>
        </Box>

        <Paper
          component="figure"
          role="img"
          aria-label="Sending pattern of each mode over time: Full video sends one block at the end, Stream sends periodic clips, Detection sends sparse individual frames."
          sx={{
            m: 0,
            p: { xs: 2.5, md: 3 },
            border: `1px solid ${palette.line}`,
            borderRadius: 1,
          }}
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              mb: 2.5,
            }}
          >
            <Typography variant="body2" sx={{ color: "text.secondary", fontWeight: 500 }}>
              Sending pattern
            </Typography>
            <Typography
              aria-hidden="true"
              sx={{ fontFamily: monoFontFamily, fontSize: "0.6875rem", color: "text.secondary" }}
            >
              time
            </Typography>
          </Box>

          <Box sx={{ display: "grid", gap: 2.5 }}>
            {MODES.map((mode) => (
              <Box
                key={mode.mode}
                sx={{
                  display: "grid",
                  gridTemplateColumns: "88px minmax(0, 1fr)",
                  gap: 2,
                  alignItems: "center",
                }}
              >
                <Typography variant="body2" sx={{ color: "text.secondary", fontSize: "0.8125rem" }}>
                  {mode.title}
                </Typography>
                <SignalDiagram mode={mode.mode} />
              </Box>
            ))}
          </Box>
        </Paper>
      </Box>

      <Box
        component="section"
        aria-label="Sending modes"
        sx={{
          mt: { xs: 6, md: 9 },
          display: "grid",
          gap: { xs: 3, md: 0 },
          gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" },
        }}
      >
        {MODES.map((mode, index) => (
          <Box
            key={mode.title}
            sx={{
              px: { md: 3 },
              pl: { md: index === 0 ? 0 : 3 },
              pr: { md: index === 2 ? 0 : 3 },
              borderLeft: {
                xs: "none",
                md: index === 0 ? "none" : `1px solid ${palette.line}`,
              },
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
              <Box sx={{ display: "flex", color: "text.secondary" }}>{mode.icon}</Box>
              <Typography variant="h6" component="h2" sx={{ fontSize: "1.0625rem" }}>
                {mode.title}
              </Typography>
            </Box>
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ mt: 1.25, lineHeight: 1.6, maxWidth: "36ch" }}
            >
              {mode.description}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
