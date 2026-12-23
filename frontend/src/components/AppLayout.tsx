import { AppBar, Box, Button, Container, Toolbar, Typography } from "@mui/material";
import { Link as RouterLink, Outlet, useLocation } from "react-router-dom";

export function AppLayout() {
  const { pathname } = useLocation();
  const isHome = pathname === "/";
  const isDetection = pathname === "/detection";

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <AppBar
        position="sticky"
        elevation={0}
        sx={{
          bgcolor: "rgba(11, 16, 32, 0.88)",
          backdropFilter: "blur(12px)",
          borderBottom: 1,
          borderColor: "divider",
        }}
      >
        <Toolbar sx={{ gap: 1.5 }}>
          <Typography
            component={RouterLink}
            to="/"
            variant="h6"
            sx={{
              flexGrow: 1,
              color: "text.primary",
              textDecoration: "none",
              fontWeight: 700,
              letterSpacing: "-0.02em",
            }}
          >
            Frame Streaming Lab
          </Typography>
          <Button
            component={RouterLink}
            to="/"
            size="small"
            variant={isHome ? "contained" : "text"}
            color={isHome ? "primary" : "inherit"}
          >
            Home
          </Button>
          <Button
            component={RouterLink}
            to="/detection"
            size="small"
            variant={isDetection ? "contained" : "text"}
            color={isDetection ? "primary" : "inherit"}
          >
            Detection
          </Button>
        </Toolbar>
      </AppBar>

      <Container component="main" maxWidth="lg" sx={{ flexGrow: 1, py: { xs: 4, md: 6 } }}>
        <Outlet />
      </Container>
    </Box>
  );
}
