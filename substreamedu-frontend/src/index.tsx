import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import { PageHold } from './routes/PageHold';
import reportWebVitals from './reportWebVitals';
import {BrowserRouter} from "react-router-dom";
import { HelmetProvider } from 'react-helmet-async';

const rootElement = document.getElementById('root') as HTMLElement;


if (rootElement.hasChildNodes()) {
    ReactDOM.hydrateRoot(
        rootElement,
        <HelmetProvider>
            <BrowserRouter>
                <PageHold>
                    <App />
                </PageHold>
            </BrowserRouter>
        </HelmetProvider>
    );
} else {
    const root = ReactDOM.createRoot(rootElement);
    root.render(
        <HelmetProvider>
            <BrowserRouter>
                <PageHold>
                    <App />
                </PageHold>
            </BrowserRouter>
        </HelmetProvider>
    );
}

reportWebVitals();