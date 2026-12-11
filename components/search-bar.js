"use client";

import { Clear, SearchOutlined } from '@mui/icons-material';
import { IconButton, InputAdornment, TextField } from '@mui/material';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import React, { useEffect, useRef, useState } from 'react';

const SearchBar = () => {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const urlSearch = searchParams.get('search') || '';
    const [search, setSearch] = useState(urlSearch);
    const isFirstMount = useRef(true);

    useEffect(() => {
        setSearch(urlSearch);
    }, [urlSearch]);

    useEffect(() => {
        if (isFirstMount.current) {
            isFirstMount.current = false;
            return;
        }
        const timer = setTimeout(() => {
            const params = new URLSearchParams(searchParams.toString());
            if (!search.trim()) {
                params.delete('search');
            } else {
                params.set('search', search.trim());
                params.set('page', '1');
            }
            const qs = params.toString();
            router.push(qs ? `${pathname}?${qs}` : pathname);
        }, 450);

        return () => clearTimeout(timer);
    }, [search, pathname, router, searchParams]);

    return (
        <TextField
            id="invoice-search"
            placeholder="Search invoice no, company, GSTIN, state..."
            variant="outlined"
            size="small"
            value={search}
            sx={{
                width: { xs: '100%', sm: 320 },
                bgcolor: '#f8fafc',
                '& .MuiOutlinedInput-root': {
                    borderRadius: 2,
                },
            }}
            onChange={(e) => setSearch(e.target.value)}
            slotProps={{
                input: {
                    startAdornment: (
                        <InputAdornment position="start">
                            <SearchOutlined fontSize="small" color="action" />
                        </InputAdornment>
                    ),
                    endAdornment: search ? (
                        <InputAdornment position="end">
                            <IconButton size="small" aria-label="Clear search" onClick={() => setSearch('')}>
                                <Clear fontSize="small" />
                            </IconButton>
                        </InputAdornment>
                    ) : null,
                },
            }}
        />
    );
};

export default SearchBar;
