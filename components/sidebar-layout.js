"use client";

import * as React from 'react';
import { styled, useTheme } from '@mui/material/styles';
import Box from '@mui/material/Box';
import MuiDrawer from '@mui/material/Drawer';
import MuiAppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import List from '@mui/material/List';
import CssBaseline from '@mui/material/CssBaseline';
import Typography from '@mui/material/Typography';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import MenuIcon from '@mui/icons-material/Menu';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Link from 'next/link';
import {
    AddCircleOutline,
    DescriptionOutlined,
    DocumentScannerOutlined,
    ReceiptLongOutlined,
} from '@mui/icons-material';
import { usePathname } from 'next/navigation';

const drawerWidth = 232;

const openedMixin = (theme) => ({
    width: drawerWidth,
    transition: theme.transitions.create('width', {
        easing: theme.transitions.easing.sharp,
        duration: theme.transitions.duration.enteringScreen,
    }),
    overflowX: 'hidden',
});

const closedMixin = (theme) => ({
    transition: theme.transitions.create('width', {
        easing: theme.transitions.easing.sharp,
        duration: theme.transitions.duration.leavingScreen,
    }),
    overflowX: 'hidden',
    width: `calc(${theme.spacing(7)} + 1px)`,
    [theme.breakpoints.up('sm')]: {
        width: `calc(${theme.spacing(8)} + 1px)`,
    },
});

const DrawerHeader = styled('div')(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: theme.spacing(0, 1.5),
    ...theme.mixins.toolbar,
}));

const AppBar = styled(MuiAppBar, {
    shouldForwardProp: (prop) => prop !== 'open',
})(({ theme }) => ({
    zIndex: theme.zIndex.drawer + 1,
    backgroundColor: '#ffffff',
    color: '#0f172a',
    borderBottom: '1px solid #e2e8f0',
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
    transition: theme.transitions.create(['width', 'margin'], {
        easing: theme.transitions.easing.sharp,
        duration: theme.transitions.duration.leavingScreen,
    }),
    variants: [
        {
            props: ({ open }) => open,
            style: {
                marginLeft: drawerWidth,
                width: `calc(100% - ${drawerWidth}px)`,
                transition: theme.transitions.create(['width', 'margin'], {
                    easing: theme.transitions.easing.sharp,
                    duration: theme.transitions.duration.enteringScreen,
                }),
            },
        },
    ],
}));

const Drawer = styled(MuiDrawer, { shouldForwardProp: (prop) => prop !== 'open' })(
    ({ theme }) => ({
        width: drawerWidth,
        flexShrink: 0,
        whiteSpace: 'nowrap',
        boxSizing: 'border-box',
        variants: [
            {
                props: ({ open }) => open,
                style: {
                    ...openedMixin(theme),
                    '& .MuiDrawer-paper': openedMixin(theme),
                },
            },
            {
                props: ({ open }) => !open,
                style: {
                    ...closedMixin(theme),
                    '& .MuiDrawer-paper': closedMixin(theme),
                },
            },
        ],
    }),
);

export default function SidebarLayout({ children }) {
    const theme = useTheme();
    const pathname = usePathname();
    const [open, setOpen] = React.useState(false);

    return (
        <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
            <CssBaseline />
            <AppBar position="fixed" open={open} className="no-print">
                <Toolbar sx={{ justifyContent: 'space-between', gap: 2 }}>
                    <Stack direction="row" alignItems="center" spacing={1.5}>
                        <IconButton
                            color="inherit"
                            aria-label="open drawer"
                            onClick={() => setOpen(true)}
                            edge="start"
                            sx={{ display: open ? 'none' : 'inline-flex' }}
                        >
                            <MenuIcon />
                        </IconButton>
                        <Box
                            component={Link}
                            href="/"
                            sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 1,
                                textDecoration: 'none',
                                color: 'inherit',
                            }}
                        >
                            <Box
                                sx={{
                                    width: 34,
                                    height: 34,
                                    borderRadius: 2,
                                    bgcolor: 'primary.main',
                                    color: '#fff',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                }}
                            >
                                <ReceiptLongOutlined fontSize="small" />
                            </Box>
                            <Box>
                                <Stack direction="row" alignItems="center" spacing={1}>
                                    <Typography variant="subtitle1" fontWeight={700} lineHeight={1.1}>
                                        InvoXL
                                    </Typography>
                                    <Chip
                                        label="Lens + AI"
                                        size="small"
                                        color="primary"
                                        variant="outlined"
                                        sx={{ height: 20, fontSize: 11, fontWeight: 600 }}
                                    />
                                </Stack>
                                <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'none', sm: 'block' } }}>
                                    Smart Invoice Scanner & Builder
                                </Typography>
                            </Box>
                        </Box>
                    </Stack>

                    <Button
                        variant="contained"
                        size="small"
                        component={Link}
                        href="/invoice/create"
                        startIcon={<AddCircleOutline />}
                        sx={{ px: 2 }}
                    >
                        Scan / New Invoice
                    </Button>
                </Toolbar>
            </AppBar>

            <Drawer variant="permanent" open={open} className="no-print">
                <DrawerHeader>
                    <Typography variant="subtitle2" fontWeight={700} color="primary" sx={{ pl: 1, opacity: open ? 1 : 0 }}>
                        Navigation
                    </Typography>
                    <IconButton onClick={() => setOpen(false)}>
                        {theme.direction === 'rtl' ? <ChevronRightIcon /> : <ChevronLeftIcon />}
                    </IconButton>
                </DrawerHeader>
                <Divider />
                <List sx={{ px: 1, pt: 1 }}>
                    <ListItem disablePadding sx={{ display: 'block', mb: 0.5 }}>
                        <ListItemButton
                            selected={pathname === "/"}
                            LinkComponent={Link}
                            href="/"
                            sx={{
                                minHeight: 46,
                                borderRadius: 2,
                                px: 2,
                                justifyContent: open ? 'initial' : 'center',
                                '&.Mui-selected': {
                                    bgcolor: 'rgba(79, 70, 229, 0.1)',
                                    color: 'primary.main',
                                    '& .MuiListItemIcon-root': { color: 'primary.main' },
                                }
                            }}
                        >
                            <ListItemIcon sx={{ minWidth: 0, justifyContent: 'center', mr: open ? 2 : 'auto' }}>
                                <DescriptionOutlined />
                            </ListItemIcon>
                            <ListItemText primary="Invoices" sx={{ opacity: open ? 1 : 0 }} />
                        </ListItemButton>
                    </ListItem>
                    <ListItem disablePadding sx={{ display: 'block' }}>
                        <ListItemButton
                            selected={pathname.startsWith("/invoice/create")}
                            LinkComponent={Link}
                            href="/invoice/create"
                            sx={{
                                minHeight: 46,
                                borderRadius: 2,
                                px: 2,
                                justifyContent: open ? 'initial' : 'center',
                                '&.Mui-selected': {
                                    bgcolor: 'rgba(79, 70, 229, 0.1)',
                                    color: 'primary.main',
                                    '& .MuiListItemIcon-root': { color: 'primary.main' },
                                }
                            }}
                        >
                            <ListItemIcon sx={{ minWidth: 0, justifyContent: 'center', mr: open ? 2 : 'auto' }}>
                                <DocumentScannerOutlined />
                            </ListItemIcon>
                            <ListItemText primary="Scan & Create" sx={{ opacity: open ? 1 : 0 }} />
                        </ListItemButton>
                    </ListItem>
                </List>
            </Drawer>

            <Box component="main" sx={{ flexGrow: 1, p: { xs: 2, sm: 3 }, width: '100%', maxWidth: '100%' }}>
                <DrawerHeader className="no-print" />
                {children}
            </Box>
        </Box>
    );
}
