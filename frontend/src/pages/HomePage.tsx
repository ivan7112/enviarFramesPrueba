import {
  ArrowForwardOutlined,
  BackHandOutlined,
  SensorsOutlined,
  VideocamOutlined,
} from "@mui/icons-material";
import { Box, Button, Paper, Typography } from "@mui/material";
import type { ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";

interface ModeDescription {
  title: string;
  description: string;
  icon: ReactNode;
}

const MODES: ModeDescription[] = [
  {
    title: "Full video",
    description:
      "Records the camera feed locally and sends one complete WebM video when you press End.",
    icon: <VideocamOutlined fontSize="large" />,
  },
  {
    title: "Stream",
    description:
      "Records short, independent WebM clips and sends one every X camera frames.",
    icon: <SensorsOutlined fontSize="large" />,
  },
  {
    title: "Detection",
    description:
      "Runs a public gesture-recognition model locally and sends a frame with its detection only when a gesture appears or changes.",
    icon: <BackHandOutlined fontSize="large" />,
  },
];

export function HomePage() {
  return (
    <Box>
      <Box component="section" sx={{ maxWidth: 860 }}>
        <Typography
          variant="h2"
          component="h1"
          sx={{
            fontWeight: 800,
            letterSpacing: "-0.03em",
            fontSize: { xs: "2.25rem", md: "3.5rem" },
            lineHeight: 1.1,
          }}
        >
          Camera-to-backend streaming, three ways.
        </Typography>
        <Typography
          variant="h6"
          component="p"
          color="text.secondary"
          sx={{ mt: 2.5, fontWeight: 400, lineHeight: 1.6, maxWidth: 760 }}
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
          endIcon={<ArrowForwardOutlined />}
          sx={{ mt: 4 }}
        >
          Open Detection
        </Button>
      </Box>

      <Box
        component="section"
        aria-label="Sending modes"
        sx={{
          mt: { xs: 5, md: 7 },
          display: "grid",
          gap: 2,
          gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" },
        }}
      >
        {MODES.map((mode) => (
          <Paper key={mode.title} variant="outlined" sx={{ p: 3, height: "100%" }}>
            <Box sx={{ color: "primary.main", display: "flex", mb: 1.5 }}>{mode.icon}</Box>
            <Typography variant="h6" component="h2" gutterBottom>
              {mode.title}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
              {mode.description}
            </Typography>
          </Paper>
        ))}
      </Box>
    </Box>
  );
}
