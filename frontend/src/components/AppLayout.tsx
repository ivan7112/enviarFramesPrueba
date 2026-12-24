import { Box, Container, Typography } from "@mui/material";
import { Link as RouterLink, Outlet, useLocation } from "react-router-dom";
import { palette } from "../theme";

interface NavItem {
  label: string;
  to: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Home", to: "/" },
  { label: "Detection", to: "/detection" },
];

function ViewfinderMark() {
  return (
    <Box
      aria-hidden="true"
      sx={{
        width: 22,
        height: 18,
        border: `1.5px solid ${palette.ink}`,
        borderRadius: "2px",
        position: "relative",
        flexShrink: 0,
        "&::after": {
          content: '""',
          position: "absolute",
          inset: "4px",
          borderRadius: "1px",
          background: palette.ink,
          opacity: 0.9,
        },
      }}
    />
  );
}

export function AppLayout() {
  const { pathname } = useLocation();

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Box
        component="header"
        sx={{
          position: "sticky",
          top: 0,
          zIndex: 10,
          bgcolor: "rgba(20, 20, 19, 0.86)",
          backdropFilter: "blur(12px)",
          borderBottom: `1px solid ${palette.line}`,
        }}
      >
        <Container maxWidth="lg">
          <Box
            sx={{
              height: 60,
              display: "flex",
              alignItems: "center",
              gap: 3,
            }}
          >
            <Box
              component={RouterLink}
              to="/"
              sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: 1.25,
                color: "text.primary",
                textDecoration: "none",
                mr: "auto",
                minWidth: 0,
              }}
            >
              <ViewfinderMark />
              <Typography
                component="span"
                sx={{
                  fontWeight: 650,
                  fontSize: "1rem",
                  letterSpacing: "-0.015em",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                Frame Streaming Lab
              </Typography>
            </Box>

            <Box
              component="nav"
              aria-label="Main"
              sx={{ display: "flex", alignItems: "stretch", gap: 0.5, height: 60 }}
            >
              {NAV_ITEMS.map((item) => {
                const active =
                  item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
                return (
                  <Box
                    key={item.to}
                    component={RouterLink}
                    to={item.to}
                    aria-current={active ? "page" : undefined}
                    sx={{
                      display: "inline-flex",
                      alignItems: "center",
                      px: 1.5,
                      color: active ? "text.primary" : "text.secondary",
                      textDecoration: "none",
                      fontSize: "0.9rem",
                      fontWeight: 500,
                      borderBottom: "2px solid",
                      borderColor: active ? palette.ink : "transparent",
                      transition: "color 120ms ease, border-color 120ms ease",
                      "&:hover": {
                        color: "text.primary",
                      },
                    }}
                  >
                    {item.label}
                  </Box>
                );
              })}
            </Box>
          </Box>
        </Container>
      </Box>

      <Container component="main" maxWidth="lg" sx={{ flexGrow: 1, py: { xs: 4, md: 6 } }}>
        <Outlet />
      </Container>
    </Box>
  );
}
