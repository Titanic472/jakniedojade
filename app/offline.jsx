import React from 'react'
import {createRoot} from 'react-dom/client'
import App from './page'

// Mount the same planner without saving server responses, tokens or user data.
createRoot(document.getElementById('planner')).render(<App/>)
