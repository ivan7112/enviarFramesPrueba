import { createTheme } from "@mui/material/styles";

export const palette = {
  chassis: "#141413",
  panel: "#1c1c1a",
  line: "#2e2c28",
  ink: "#f1ede4",
  muted: "#a39f93",
  rec: "#ff5a45",
  ok: "#7fc8a1",
  warn: "#e9b44c",
  info: "#9bb4d6",
} as const;

export const sansFontFamily = [
  '"Archivo Variable"',
  "Archivo",
  "system-ui",
  "-apple-system",
  '"Segoe UI"',
  "sans-serif",
].join(",");

export const monoFontFamily = [
  '"IBM Plex Mono"',
  "ui-monospace",
  "SFMono-Regular",
  "Menlo",
  "monospace",
].join(",");

export const theme = createTheme({
  palette: {
    mode: "dark",
    primary: {
      main: palette.ink,
      contrastText: palette.chassis,
    },
    secondary: {
      main: palette.ok,
      contrastText: palette.chassis,
    },
    error: {
      main: palette.rec,
      contrastText: palette.chassis,
    },
    warning: {
      main: palette.warn,
      contrastText: palette.chassis,
    },
    success: {
      main: palette.ok,
      contrastText: palette.chassis,
    },
    info: {
      main: palette.info,
      contrastText: palette.chassis,
    },
    background: {
      default: palette.chassis,
      paper: palette.panel,
    },
    text: {
      primary: palette.ink,
      secondary: palette.muted,
    },
    divider: palette.line,
  },
  shape: {
    borderRadius: 4,
  },
  typography: {
    fontFamily: sansFontFamily,
    h1: { fontWeight: 650, letterSpacing: "-0.03em", lineHeight: 1.05 },
    h2: { fontWeight: 650, letterSpacing: "-0.025em", lineHeight: 1.1 },
    h3: { fontWeight: 650, letterSpacing: "-0.02em", lineHeight: 1.15 },
    h4: { fontWeight: 600, letterSpacing: "-0.015em" },
    h5: { fontWeight: 600, letterSpacing: "-0.01em" },
    h6: { fontWeight: 600, letterSpacing: "-0.01em" },
    body1: { lineHeight: 1.6 },
    body2: { lineHeight: 1.55 },
    button: {
      textTransform: "none",
      fontWeight: 600,
      letterSpacing: 0,
    },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        html: { colorScheme: "dark" },
        body: {
          backgroundColor: palette.chassis,
          color: palette.ink,
          WebkitFontSmoothing: "antialiased",
          MozOsxFontSmoothing: "grayscale",
        },
        "::selection": {
          backgroundColor: palette.ink,
          color: palette.chassis,
        },
        ":focus-visible": {
          outline: `2px solid ${palette.ink}`,
          outlineOffset: 2,
        },
        "@media (prefers-reduced-motion: reduce)": {
          "*, *::before, *::after": {
            animationDuration: "0.01ms !important",
            animationIterationCount: "1 !important",
            transitionDuration: "0.01ms !important",
          },
        },
      },
    },
    MuiPaper: {
      defaultProps: {
        elevation: 0,
      },
      styleOverrides: {
        root: {
          backgroundImage: "none",
        },
        outlined: {
          borderColor: palette.line,
        },
      },
    },
    MuiButton: {
      defaultProps: {
        disableElevation: true,
      },
      styleOverrides: {
        root: {
          borderRadius: 4,
          "&.Mui-disabled": {
            color: "rgba(241, 237, 228, 0.35)",
            borderColor: palette.line,
          },
        },
        sizeLarge: {
          padding: "10px 22px",
          fontSize: "0.95rem",
        },
      },
      variants: [
        {
          props: { variant: "contained", color: "primary" },
          style: {
            backgroundColor: palette.ink,
            color: palette.chassis,
            "&:hover": {
              backgroundColor: "#ffffff",
            },
            "&.Mui-disabled": {
              backgroundColor: "rgba(241, 237, 228, 0.16)",
              color: "rgba(241, 237, 228, 0.4)",
            },
          },
        },
        {
          props: { variant: "outlined" },
          style: {
            borderColor: "rgba(241, 237, 228, 0.24)",
            "&:hover": {
              borderColor: palette.ink,
              backgroundColor: "rgba(241, 237, 228, 0.05)",
            },
            "&.Mui-disabled": {
              borderColor: palette.line,
              color: "rgba(241, 237, 228, 0.35)",
            },
          },
        },
      ],
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 4,
          "& .MuiOutlinedInput-notchedOutline": {
            borderColor: "rgba(241, 237, 228, 0.24)",
          },
          "&:hover .MuiOutlinedInput-notchedOutline": {
            borderColor: "rgba(241, 237, 228, 0.5)",
          },
          "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
            borderColor: palette.ink,
          },
        },
      },
    },
    MuiTooltip: {
      defaultProps: {
        arrow: false,
      },
      styleOverrides: {
        tooltip: {
          backgroundColor: palette.ink,
          color: palette.chassis,
          fontSize: 12,
          fontFamily: sansFontFamily,
          borderRadius: 3,
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: {
          borderRadius: 4,
          fontSize: "0.875rem",
          alignItems: "center",
        },
      },
    },
  },
});
